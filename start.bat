@echo off
setlocal
pushd "%~dp0"
set "COMPOSE_FILE=Docker-compose.yml"

if not exist "%COMPOSE_FILE%" (
  echo [ERROR] %COMPOSE_FILE% was not found in the repository root.
  goto :failure
)

if not exist ".env" (
  echo [ERROR] Root .env file is missing.
  echo Add GEMINI_API_KEY and TAVILY_API_KEY to .env, then retry.
  goto :failure
)

findstr /R /C:"^[ ]*GEMINI_API_KEY[ ]*=" ".env" >nul
if errorlevel 1 (
  echo [ERROR] GEMINI_API_KEY is missing from the root .env file.
  goto :failure
)
findstr /R /C:"^[ ]*TAVILY_API_KEY[ ]*=" ".env" >nul
if errorlevel 1 (
  echo [ERROR] TAVILY_API_KEY is missing from the root .env file.
  goto :failure
)

docker info >nul 2>&1
if not errorlevel 1 goto :docker_ready

echo [INFO] Docker Engine is not running. Attempting to start Docker Desktop...
set "DOCKER_DESKTOP=%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe"
if not exist "%DOCKER_DESKTOP%" set "DOCKER_DESKTOP=%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
if not exist "%DOCKER_DESKTOP%" set "DOCKER_DESKTOP=%ProgramFiles(x86)%\Docker\Docker\Docker Desktop.exe"
if not exist "%DOCKER_DESKTOP%" set "DOCKER_DESKTOP=%LOCALAPPDATA%\Docker\Docker Desktop.exe"
if not exist "%DOCKER_DESKTOP%" (
  echo [ERROR] Docker Desktop was not found in the default install locations.
  echo Start Docker Engine manually, then retry.
  goto :failure
)

start "" "%DOCKER_DESKTOP%"

echo [INFO] Waiting for Docker Engine to become ready...
set /a DOCKER_WAIT=0
:wait_docker
docker info >nul 2>&1
if not errorlevel 1 goto :docker_ready
if %DOCKER_WAIT% GEQ 60 (
  echo [ERROR] Docker Engine did not become ready within 3 minutes. Check Docker Desktop, then retry.
  goto :failure
)
set /a DOCKER_WAIT+=1
ping -n 4 127.0.0.1 >nul
goto :wait_docker

:docker_ready
echo [INFO] Docker Engine is ready.

docker compose version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker Compose V2 is unavailable. Update Docker Desktop and retry.
  goto :failure
)

echo [INFO] Creating any missing containers and starting both services...
docker compose -f "%COMPOSE_FILE%" up --build --detach backend frontend
if errorlevel 1 (
  echo [ERROR] Docker Compose could not build or start the services.
  goto :failure
)

start "Orchestra AI - BACKEND" cmd /k "docker compose -f ""%COMPOSE_FILE%"" logs --tail 100 --follow backend"
start "Orchestra AI - FRONTEND" cmd /k "docker compose -f ""%COMPOSE_FILE%"" logs --tail 100 --follow frontend"
start "" "http://localhost:3000"

echo.
echo [READY] Frontend: http://localhost:3000
echo [READY] Backend:  http://localhost:8000/health
echo Separate backend and frontend log windows are open.
popd
pause >nul
endlocal
exit /b 0

:failure
echo.
popd
pause
endlocal
exit /b 1

