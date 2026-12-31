
import sqlite3

database = "database/projects.db"

connection = sqlite3.connect(database)

tables = connection.execute(
    "SELECT name FROM sqlite_master WHERE type='table'"
).fetchall()

print("\nDATABASE TABLES")

for table in tables:
    name = table[0]

    print("\nTABLE:", name)

    columns = connection.execute(
        f"PRAGMA table_info({name})"
    ).fetchall()

    print("COLUMNS:", columns)

    count = connection.execute(
        f"SELECT COUNT(*) FROM {name}"
    ).fetchone()[0]

    print("RECORDS:", count)

connection.close()
