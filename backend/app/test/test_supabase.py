from app.core.db import get_db

db = get_db()

row = db.table("runs").insert({"user_id": "test-user", "query": "connection test"}).execute()
run_id = row.data[0]["id"]
print("inserted:", run_id, "| status:", row.data[0]["status"])

read = db.table("runs").select("id,query,status").eq("id", run_id).execute()
print("read back:", read.data)

db.table("runs").delete().eq("id", run_id).execute()
print("deleted test row")

print("storage buckets:", [b.name for b in db.storage.list_buckets()])