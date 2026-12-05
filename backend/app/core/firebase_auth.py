import json
from threading import Lock
from pathlib import Path
from typing import Any

import firebase_admin
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth, credentials

from app.core.config import BACKEND_DIR, settings

_bearer_scheme = HTTPBearer(auto_error=False)
_app_lock = Lock()


def _get_firebase_app() -> firebase_admin.App:
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    with _app_lock:
        try:
            return firebase_admin.get_app()
        except ValueError:
            pass

        project_id = settings.firebase_project_id
        service_account_path = settings.firebase_service_account_path
        service_account_json = settings.firebase_service_account_json
        if not project_id or not (service_account_path or service_account_json):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase Admin credentials are not configured on the backend.",
            )

        try:
            if service_account_path:
                path = Path(service_account_path)
                if not path.is_absolute():
                    path = BACKEND_DIR / path
                service_account_json = path.read_text(encoding="utf-8-sig")

            service_account_info = json.loads(service_account_json)
            if not isinstance(service_account_info, dict):
                raise ValueError("The service account JSON must be an object.")
            if service_account_info.get("project_id") != project_id:
                raise ValueError("The service account project_id does not match FIREBASE_PROJECT_ID.")
            certificate = credentials.Certificate(service_account_info)
            return firebase_admin.initialize_app(
                certificate,
                options={"projectId": project_id},
            )
        except (OSError, TypeError, ValueError) as error:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase Admin credentials are invalid or do not match the configured project.",
            ) from error


def require_firebase_user(
    credentials_header: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> dict[str, Any]:
    if credentials_header is None or credentials_header.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A Firebase ID token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    app = _get_firebase_app()
    try:
        return auth.verify_id_token(
            credentials_header.credentials, app=app, clock_skew_seconds=30)
    except auth.InvalidIdTokenError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The Firebase ID token is invalid or expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from error
