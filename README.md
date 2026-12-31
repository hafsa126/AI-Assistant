# AI Assistant

#### Video Demo
[INSERT YOUR YOUTUBE VIDEO URL]

#### Project Description

AI Assistant is a full-stack web application prototype designed to bring several useful software planning and career management tools into one workspace. It helps users organise software project ideas, explore technology solutions for business requirements, save project information, and track job applications.

The purpose of this project is to provide a centralised dashboard where users can manage different tasks without switching between multiple tools. The application combines a Python Flask backend, an SQLite database, and a frontend built using HTML, CSS, and JavaScript.

Although the application is named AI Assistant, its current implementation does not use an external AI model. Some features use predefined rules and structured development guidance. The project is designed as a foundation that can be extended with actual AI integrations in the future.

#### Features

**1. Dashboard**

The dashboard provides an overview of the workspace, including project counts, saved items, and job applications. It also provides quick access to the application's main tools.

**2. Project Builder**

The Project Builder accepts a project idea and its type. It generates a structured project overview using predefined development guidance and saves the resulting record in the SQLite database. This allows users to organise and revisit their project ideas.

**3. Saved Items**

This section retrieves previously saved project records from the database, allowing users to access information generated through the Project Builder.

**4. Service Finder**

The Service Finder recommends technology solutions based on a user's stated business needs and budget. It currently uses predefined rules rather than an external recommendation or AI service.

**5. Career Tracker**

The Career Tracker allows users to add job applications and monitor their progress. Each application can have one of the following statuses: Saved, Applied, Interview, Selected, or Rejected.

**6. Additional Interface Sections**

The application also includes navigation for features such as AI Chat and Product Comparison. Some of these sections are currently placeholders and are intended for future development.

#### Technologies Used

- **Python:** Backend programming and application logic.
- **Flask:** Web framework used to handle HTTP requests, routes, and communication between the frontend and backend.
- **SQLite:** Relational database used to store project and career-related records.
- **HTML:** Structure of the web application.
- **CSS:** Styling, layout, responsiveness, and visual design.
- **JavaScript:** Frontend interactions, navigation, and communication with backend API endpoints.
- **Git and GitHub:** Version control and source code management.

#### Project Structure

The project is organised into separate files to keep the backend, frontend, and database responsibilities distinct.

- `app.py` contains the Flask application, route definitions, backend logic, and database operations.
- `requirements.txt` lists the Python packages required to run the application.
- `templates/index.html` contains the main HTML structure and interface sections.
- `static/style.css` contains the application's styling, including the dashboard layout, navigation, cards, and responsive design.
- `static/script.js` manages frontend interactions, navigation, event handling, and communication with the backend.
- `database/projects.db` is the local SQLite database used to persist application records. It is generated locally when the application initialises its database.

The `.gitignore` file excludes files that should not be tracked by Git, including locally generated database files where configured.

#### Database and Backend Design

Flask handles requests from the frontend and performs the required application operations. The frontend communicates with the backend through HTTP endpoints that exchange JSON data.

SQLite was selected because it provides a lightweight relational database without requiring a separate database server. It is suitable for this prototype and allows records to persist between application sessions.

The application initialises its database and required tables when it is started directly through `python app.py`.

#### Installation and Setup

**Requirements:**
- Python 3.13
- pip

**1. Clone the repository**

```bash
git clone https://github.com/hafsa126/AI-Assistant.git
```

**2. Navigate to the project directory**

```bash
cd AI-Assistant
```

**3. Install dependencies**

```bash
pip install -r requirements.txt
```

**4. Start the application**

```bash
python app.py
```

**5. Open the application**

Visit:

`http://127.0.0.1:5000/`

The Flask development server will make the application available locally.

#### Current Limitations

The current version is a functional prototype rather than a fully integrated AI platform.

- Project Builder uses predefined development guidance rather than an AI model.
- Service Finder relies on rule-based recommendations.
- File attachment functionality does not yet upload or process file contents.
- AI Chat and Product Comparison are not fully implemented.
- User authentication and account management are not implemented.
- Production deployment and production-level security configuration remain future work.

#### Design Decisions and Future Improvements

Flask was selected because it provides a straightforward way to connect Python backend logic with a web-based frontend. SQLite was chosen to avoid the additional configuration and maintenance required by a separate database server.

The application uses a central dashboard to make its tools accessible from one place. Separating the backend, frontend structure, styling, and JavaScript logic also makes the codebase easier to maintain and extend.

With more development time, I would integrate an actual AI model through an API, implement file uploading and document processing, add authentication, complete the remaining interface sections, and improve application security, testing, and deployment.

#### Project Information

- **Project Title:** AI Assistant
- **Project Type:** Full-Stack Web Application Prototype
- **Developer:** [Your Name]
- **Status:** Development