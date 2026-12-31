
"""
AI Assistant — Flask Backend

Development assistance: OpenAI ChatGPT was used to help design and
implement parts of this backend. The project author should review,
understand, test, and adapt the code.

Features:
- Project management
- Saved items
- Activity history
- Career tracker
- Project Builder
- Service Finder
- Health endpoint

AI Chat and actual file processing require separate integrations.
"""

from contextlib import contextmanager
from html import escape
import logging
import os
import sqlite3

from flask import Flask, jsonify, render_template, request


# ---------------------------------------------------------
# 1. APPLICATION CONFIGURATION
# ---------------------------------------------------------

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_DIR = os.path.join(BASE_DIR, "database")
DATABASE = os.path.join(DATABASE_DIR, "projects.db")

os.makedirs(DATABASE_DIR, exist_ok=True)

app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# ---------------------------------------------------------
# 2. DATABASE CONNECTION
# ---------------------------------------------------------

@contextmanager
def get_db():
    """Open a database connection and close it safely."""
    connection = sqlite3.connect(DATABASE, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")

    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def record_activity(
    connection,
    activity_type,
    description,
    entity_type=None,
    entity_id=None
):
    """Record an event in the activity history."""

    connection.execute(
        """
        INSERT INTO activity_history
        (activity_type, description, entity_type, entity_id)
        VALUES (?, ?, ?, ?)
        """,
        (
            activity_type,
            description,
            entity_type,
            entity_id
        )
    )


# ---------------------------------------------------------
# 3. DATABASE INITIALIZATION AND MIGRATION
# ---------------------------------------------------------

def get_columns(connection, table_name):
    """Return the existing column names for a table."""

    rows = connection.execute(
        f"PRAGMA table_info({table_name})"
    ).fetchall()

    return {row["name"] for row in rows}


def add_column_if_missing(connection, table, column, definition):
    """Add a column without replacing existing data."""

    columns = get_columns(connection, table)

    if column not in columns:
        connection.execute(
            f"ALTER TABLE {table} ADD COLUMN {column} {definition}"
        )


def init_db():
    """Create tables and safely upgrade the existing database."""

    with get_db() as conn:

        # Existing projects table.
        conn.execute("""
            CREATE TABLE IF NOT EXISTS projects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                idea TEXT NOT NULL,
                project_type TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Existing jobs table.
        conn.execute("""
            CREATE TABLE IF NOT EXISTS jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_title TEXT NOT NULL,
                company TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Upgrade projects table while preserving old columns.
        add_column_if_missing(conn, "projects", "title", "TEXT")
        add_column_if_missing(conn, "projects", "description", "TEXT")
        add_column_if_missing(conn, "projects", "category", "TEXT")
        add_column_if_missing(conn, "projects", "status", "TEXT")
        add_column_if_missing(conn, "projects", "updated_at", "TIMESTAMP")

        # Populate new fields from existing legacy data.
        conn.execute("""
            UPDATE projects
            SET
                title = COALESCE(NULLIF(title, ''), substr(idea, 1, 100)),
                description = COALESCE(description, idea),
                category = COALESCE(category, project_type),
                status = COALESCE(status, 'Planning'),
                updated_at = COALESCE(updated_at, created_at)
            WHERE title IS NULL
               OR description IS NULL
               OR category IS NULL
               OR status IS NULL
               OR updated_at IS NULL
        """)

        # Upgrade jobs table.
        add_column_if_missing(conn, "jobs", "updated_at", "TIMESTAMP")

        conn.execute("""
            UPDATE jobs
            SET updated_at = created_at
            WHERE updated_at IS NULL
        """)

        # Saved items.
        conn.execute("""
            CREATE TABLE IF NOT EXISTS saved_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_type TEXT NOT NULL DEFAULT 'Resource',
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                source_url TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Activity history.
        conn.execute("""
            CREATE TABLE IF NOT EXISTS activity_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                activity_type TEXT NOT NULL,
                description TEXT NOT NULL,
                entity_type TEXT,
                entity_id INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Useful indexes.
        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_projects_updated
            ON projects(updated_at)
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_jobs_created
            ON jobs(created_at)
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_history_created
            ON activity_history(created_at)
        """)


# ---------------------------------------------------------
# 4. GENERAL VALIDATION HELPERS
# ---------------------------------------------------------

def read_json():
    """Read a JSON request and return a consistent error."""

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return None

    return data


def clean_text(value, maximum_length, field_name):
    """Validate and clean a text value."""

    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")

    value = value.strip()

    if len(value) > maximum_length:
        raise ValueError(
            f"{field_name} cannot exceed {maximum_length} characters."
        )

    return value


def validate_url(value):
    """Allow only HTTP and HTTPS URLs."""

    value = clean_text(value, 1000, "URL")

    if value and not value.startswith(("https://", "http://")):
        raise ValueError("URL must begin with http:// or https://.")

    return value


def error_response(message, status_code=400):
    return jsonify({"error": message}), status_code


# ---------------------------------------------------------
# 5. DASHBOARD AND HEALTH
# ---------------------------------------------------------

@app.route("/")
def dashboard():
    return render_template("index.html")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "running",
        "application": "AI Assistant"
    })


# ---------------------------------------------------------
# 6. PROJECT MANAGEMENT
# ---------------------------------------------------------

@app.route("/api/projects", methods=["GET"])
def get_projects():

    with get_db() as conn:
        projects = conn.execute("""
            SELECT *
            FROM projects
            ORDER BY updated_at DESC, id DESC
        """).fetchall()

    return jsonify([dict(project) for project in projects])


@app.route("/api/projects", methods=["POST"])
def create_project():

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        title = clean_text(
            data.get("title", data.get("project_title", "")),
            150,
            "Project title"
        )

        description = clean_text(
            data.get("description", ""),
            3000,
            "Description"
        )

        category = clean_text(
            data.get("category", "General"),
            100,
            "Category"
        )

        status = clean_text(
            data.get("status", "Planning"),
            50,
            "Status"
        )

        if not title:
            raise ValueError("Please enter a project title.")

        if not category:
            category = "General"

        if not status:
            status = "Planning"

    except ValueError as error:
        return error_response(str(error))

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO projects (
                idea,
                project_type,
                title,
                description,
                category,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            description or title,
            category,
            title,
            description,
            category,
            status
        ))

        project_id = cursor.lastrowid

        record_activity(
            conn,
            "Project created",
            f"Created project: {title}",
            "project",
            project_id
        )

        project = conn.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

    return jsonify({
        "message": "Project created successfully.",
        "project": dict(project)
    }), 201


@app.route("/api/projects/<int:project_id>", methods=["PUT"])
def update_project(project_id):

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        title = clean_text(
            data.get("title", data.get("project_title", "")),
            150,
            "Project title"
        )

        description = clean_text(
            data.get("description", ""),
            3000,
            "Description"
        )

        category = clean_text(
            data.get("category", "General"),
            100,
            "Category"
        )

        status = clean_text(
            data.get("status", "Planning"),
            50,
            "Status"
        )

        if not title:
            raise ValueError("Please enter a project title.")

    except ValueError as error:
        return error_response(str(error))

    with get_db() as conn:

        existing = conn.execute(
            "SELECT id FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

        if existing is None:
            return error_response("Project not found.", 404)

        conn.execute("""
            UPDATE projects
            SET
                idea = ?,
                project_type = ?,
                title = ?,
                description = ?,
                category = ?,
                status = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (
            description or title,
            category,
            title,
            description,
            category,
            status,
            project_id
        ))

        record_activity(
            conn,
            "Project updated",
            f"Updated project: {title}",
            "project",
            project_id
        )

        project = conn.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

    return jsonify({
        "message": "Project updated successfully.",
        "project": dict(project)
    })


@app.route("/api/projects/<int:project_id>", methods=["DELETE"])
def delete_project(project_id):

    with get_db() as conn:

        project = conn.execute(
            "SELECT title, idea FROM projects WHERE id = ?",
            (project_id,)
        ).fetchone()

        if project is None:
            return error_response("Project not found.", 404)

        title = project["title"] or project["idea"]

        conn.execute(
            "DELETE FROM projects WHERE id = ?",
            (project_id,)
        )

        record_activity(
            conn,
            "Project deleted",
            f"Deleted project: {title}",
            "project",
            project_id
        )

    return jsonify({"message": "Project deleted successfully."})


# ---------------------------------------------------------
# 7. PROJECT BUILDER
# ---------------------------------------------------------

@app.route("/generate-project", methods=["POST"])
def generate_project():

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        idea = clean_text(
            data.get("idea", ""),
            1000,
            "Project idea"
        )

        project_type = clean_text(
            data.get("project_type", "Web Application"),
            100,
            "Project type"
        )

        if not idea:
            raise ValueError("Please enter a project idea.")

        if not project_type:
            project_type = "Web Application"

    except ValueError as error:
        return error_response(str(error))

    safe_idea = escape(idea)
    safe_type = escape(project_type)

    result = f"""
        <h2>Project Overview</h2>
        <p><strong>Project idea:</strong> {safe_idea}</p>
        <p><strong>Project type:</strong> {safe_type}</p>

        <h3>Suggested Development Steps</h3>
        <ol>
            <li>Define the problem and target users.</li>
            <li>Identify the essential features.</li>
            <li>Design the interface and database.</li>
            <li>Develop the frontend and backend.</li>
            <li>Test the application and fix errors.</li>
            <li>Deploy and maintain the application.</li>
        </ol>

        <h3>Suggested Technology</h3>
        <p>Choose technologies based on the project's actual requirements.
        Python, Flask, JavaScript and SQLite are possible options.</p>
    """

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO projects (
                idea,
                project_type,
                title,
                description,
                category,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            idea,
            project_type,
            idea[:150],
            idea,
            project_type,
            "Planning"
        ))

        project_id = cursor.lastrowid

        record_activity(
            conn,
            "Project generated",
            f"Generated project plan: {idea[:100]}",
            "project",
            project_id
        )

    return jsonify({
        "id": project_id,
        "result": result,
        "message": "Project plan generated and saved successfully."
    }), 201


# Legacy route retained for compatibility.
@app.route("/saved-projects", methods=["GET"])
def saved_projects():
    return get_projects()


# ---------------------------------------------------------
# 8. SAVED ITEMS
# ---------------------------------------------------------

@app.route("/api/saved-items", methods=["GET"])
def get_saved_items():

    with get_db() as conn:
        items = conn.execute("""
            SELECT *
            FROM saved_items
            ORDER BY created_at DESC, id DESC
        """).fetchall()

    return jsonify([dict(item) for item in items])


@app.route("/api/saved-items", methods=["POST"])
def create_saved_item():

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        title = clean_text(data.get("title", ""), 150, "Title")

        description = clean_text(
            data.get("description", ""),
            3000,
            "Description"
        )

        item_type = clean_text(
            data.get("item_type", data.get("type", "Resource")),
            50,
            "Item type"
        )

        source_url = validate_url(
            data.get("source_url", data.get("url", ""))
        )

        if not title:
            raise ValueError("Please enter a title.")

        if not item_type:
            item_type = "Resource"

    except ValueError as error:
        return error_response(str(error))

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO saved_items (
                item_type,
                title,
                description,
                source_url
            )
            VALUES (?, ?, ?, ?)
        """, (
            item_type,
            title,
            description,
            source_url
        ))

        item_id = cursor.lastrowid

        record_activity(
            conn,
            "Saved item added",
            f"Saved item: {title}",
            "saved_item",
            item_id
        )

        item = conn.execute(
            "SELECT * FROM saved_items WHERE id = ?",
            (item_id,)
        ).fetchone()

    return jsonify({
        "message": "Item saved successfully.",
        "item": dict(item)
    }), 201


@app.route("/api/saved-items/<int:item_id>", methods=["PUT"])
def update_saved_item(item_id):

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        title = clean_text(data.get("title", ""), 150, "Title")

        description = clean_text(
            data.get("description", ""),
            3000,
            "Description"
        )

        item_type = clean_text(
            data.get("item_type", data.get("type", "Resource")),
            50,
            "Item type"
        )

        source_url = validate_url(
            data.get("source_url", data.get("url", ""))
        )

        if not title:
            raise ValueError("Please enter a title.")

    except ValueError as error:
        return error_response(str(error))

    with get_db() as conn:

        existing = conn.execute(
            "SELECT id FROM saved_items WHERE id = ?",
            (item_id,)
        ).fetchone()

        if existing is None:
            return error_response("Saved item not found.", 404)

        conn.execute("""
            UPDATE saved_items
            SET
                item_type = ?,
                title = ?,
                description = ?,
                source_url = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (
            item_type,
            title,
            description,
            source_url,
            item_id
        ))

        record_activity(
            conn,
            "Saved item updated",
            f"Updated saved item: {title}",
            "saved_item",
            item_id
        )

        item = conn.execute(
            "SELECT * FROM saved_items WHERE id = ?",
            (item_id,)
        ).fetchone()

    return jsonify({
        "message": "Saved item updated successfully.",
        "item": dict(item)
    })


@app.route("/api/saved-items/<int:item_id>", methods=["DELETE"])
def delete_saved_item(item_id):

    with get_db() as conn:

        item = conn.execute(
            "SELECT title FROM saved_items WHERE id = ?",
            (item_id,)
        ).fetchone()

        if item is None:
            return error_response("Saved item not found.", 404)

        conn.execute(
            "DELETE FROM saved_items WHERE id = ?",
            (item_id,)
        )

        record_activity(
            conn,
            "Saved item deleted",
            f"Deleted saved item: {item['title']}",
            "saved_item",
            item_id
        )

    return jsonify({"message": "Saved item deleted successfully."})


# ---------------------------------------------------------
# 9. ACTIVITY HISTORY
# ---------------------------------------------------------

@app.route("/api/history", methods=["GET"])
def get_history():

    with get_db() as conn:
        history = conn.execute("""
            SELECT *
            FROM activity_history
            ORDER BY created_at DESC, id DESC
            LIMIT 500
        """).fetchall()

    return jsonify([dict(item) for item in history])


# ---------------------------------------------------------
# 10. CAREER TRACKER
# ---------------------------------------------------------

ALLOWED_JOB_STATUSES = {
    "Saved",
    "Applied",
    "Interview",
    "Selected",
    "Rejected"
}


def validate_job_data(data):

    job_title = clean_text(
        data.get("job_title", data.get("title", "")),
        150,
        "Job title"
    )

    company = clean_text(
        data.get("company", data.get("company_name", "")),
        150,
        "Company"
    )

    status = clean_text(
        data.get("status", "Saved"),
        50,
        "Status"
    )

    if not job_title:
        raise ValueError("Please enter a job title.")

    if not company:
        raise ValueError("Please enter a company name.")

    if status not in ALLOWED_JOB_STATUSES:
        raise ValueError("Please select a valid job status.")

    return job_title, company, status


@app.route("/api/jobs", methods=["GET"])
@app.route("/jobs", methods=["GET"])
def get_jobs():

    with get_db() as conn:
        jobs = conn.execute("""
            SELECT *
            FROM jobs
            ORDER BY created_at DESC, id DESC
        """).fetchall()

    return jsonify([dict(job) for job in jobs])


@app.route("/api/jobs", methods=["POST"])
@app.route("/add-job", methods=["POST"])
def add_job():

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        job_title, company, status = validate_job_data(data)

    except ValueError as error:
        return error_response(str(error))

    with get_db() as conn:

        cursor = conn.execute("""
            INSERT INTO jobs (job_title, company, status)
            VALUES (?, ?, ?)
        """, (
            job_title,
            company,
            status
        ))

        job_id = cursor.lastrowid

        record_activity(
            conn,
            "Job application added",
            f"Added {job_title} at {company}",
            "job",
            job_id
        )

        job = conn.execute(
            "SELECT * FROM jobs WHERE id = ?",
            (job_id,)
        ).fetchone()

    return jsonify({
        "message": "Job added successfully.",
        "job": dict(job)
    }), 201


@app.route("/api/jobs/<int:job_id>", methods=["PUT"])
def update_job(job_id):

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    try:
        job_title, company, status = validate_job_data(data)

    except ValueError as error:
        return error_response(str(error))

    with get_db() as conn:

        existing = conn.execute(
            "SELECT id FROM jobs WHERE id = ?",
            (job_id,)
        ).fetchone()

        if existing is None:
            return error_response("Job application not found.", 404)

        conn.execute("""
            UPDATE jobs
            SET
                job_title = ?,
                company = ?,
                status = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (
            job_title,
            company,
            status,
            job_id
        ))

        record_activity(
            conn,
            "Job application updated",
            f"Updated {job_title} at {company}",
            "job",
            job_id
        )

        job = conn.execute(
            "SELECT * FROM jobs WHERE id = ?",
            (job_id,)
        ).fetchone()

    return jsonify({
        "message": "Job updated successfully.",
        "job": dict(job)
    })


@app.route("/api/jobs/<int:job_id>", methods=["DELETE"])
def delete_job(job_id):

    with get_db() as conn:

        job = conn.execute(
            "SELECT job_title, company FROM jobs WHERE id = ?",
            (job_id,)
        ).fetchone()

        if job is None:
            return error_response("Job application not found.", 404)

        conn.execute(
            "DELETE FROM jobs WHERE id = ?",
            (job_id,)
        )

        record_activity(
            conn,
            "Job application deleted",
            f"Deleted {job['job_title']} at {job['company']}",
            "job",
            job_id
        )

    return jsonify({"message": "Job deleted successfully."})


# ---------------------------------------------------------
# 11. SERVICE FINDER
# ---------------------------------------------------------

SERVICE_RECOMMENDATIONS = {
    "website": {
        "low": (
            "Start with a simple website using HTML, CSS and JavaScript, "
            "or use a suitable website builder."
        ),
        "medium": (
            "Consider a custom website using Flask or Django, "
            "with a database if required."
        ),
        "high": (
            "Consider a full-stack website with a custom backend, "
            "database, authentication and deployment infrastructure."
        )
    },

    "automation": {
        "low": (
            "Start with Python scripts to automate repetitive tasks."
        ),
        "medium": (
            "Consider Python automation using APIs and workflow tools."
        ),
        "high": (
            "Consider a custom automation platform with integrated "
            "business workflows, monitoring and error handling."
        )
    },

    "data": {
        "low": (
            "Use Excel or Google Sheets for basic data management "
            "and reporting."
        ),
        "medium": (
            "Consider Python, Pandas, SQL and data visualization tools."
        ),
        "high": (
            "Consider a custom analytics solution with a database, "
            "automated pipelines and a business intelligence dashboard."
        )
    },

    "mobile": {
        "low": (
            "Consider a basic mobile application prototype using "
            "a suitable low-code tool."
        ),
        "medium": (
            "Consider Flutter for cross-platform mobile development."
        ),
        "high": (
            "Consider a custom mobile application with a dedicated "
            "backend, database and deployment plan."
        )
    },

    "cloud": {
        "low": (
            "Start with a basic cloud storage or hosting service."
        ),
        "medium": (
            "Consider managed cloud hosting, storage and backups."
        ),
        "high": (
            "Consider scalable cloud infrastructure with monitoring, "
            "security controls and disaster recovery."
        )
    }
}


@app.route("/find-service", methods=["POST"])
def find_service():

    data = read_json()

    if data is None:
        return error_response("Invalid JSON request.")

    problem = data.get("problem")
    budget = data.get("budget")

    if not isinstance(problem, str) or not isinstance(budget, str):
        return error_response(
            "Business need and budget must be text."
        )

    problem = problem.strip().lower()
    budget = budget.strip().lower()

    if problem not in SERVICE_RECOMMENDATIONS:
        return error_response("Please select a valid business need.")

    if budget not in {"low", "medium", "high"}:
        return error_response("Please select a valid budget.")

    recommendation = SERVICE_RECOMMENDATIONS[problem][budget]

    with get_db() as conn:
        record_activity(
            conn,
            "Service recommendation generated",
            f"Generated a {problem} recommendation with {budget} budget.",
            "service",
            None
        )

    return jsonify({
        "recommendation": recommendation,
        "message": "Recommendation generated successfully."
    })


# ---------------------------------------------------------
# 12. ERROR HANDLERS
# ---------------------------------------------------------

@app.errorhandler(404)
def not_found(error):
    return jsonify({
        "error": "The requested resource was not found."
    }), 404


@app.errorhandler(405)
def method_not_allowed(error):
    return jsonify({
        "error": "This HTTP method is not supported for this resource."
    }), 405


@app.errorhandler(413)
def request_too_large(error):
    return jsonify({
        "error": "The submitted request is too large."
    }), 413


@app.errorhandler(500)
def internal_server_error(error):
    logger.exception("Unexpected application error: %s", error)

    return jsonify({
        "error": "An unexpected server error occurred."
    }), 500


# ---------------------------------------------------------
# 13. START APPLICATION
# ---------------------------------------------------------

init_db()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
