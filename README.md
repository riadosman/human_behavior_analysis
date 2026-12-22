# Human Behavior and Wellbeing Analysis System

A web-based database project for analyzing digital behavior, device usage, sleep, daily activities, and wellbeing scores.

## Technologies

- Microsoft SQL Server
- Node.js
- Express.js
- HTML, CSS, and JavaScript
- Chart.js
- Python, Pandas, and PyODBC

## Main Features

- Dashboard with KPI cards
- Dynamic filtering by date, age group, gender, and profession
- Wellbeing and sleep analysis charts
- Activity and screen-addiction analysis
- SQL query analysis panel
- CRUD data management
- Business-rule testing panel
- Database schema documentation

## Project Structure

```text
backend/
  server.js              Backend API
  package.json           Node.js dependencies

frontend/
  index.html             Web interface
  script.js              Frontend logic
  style.css              Application styling

helpers/
  csv_to_sql.py          CSV import script
  human_digital_behavior_wellbeing.csv

sql_schema.txt           Database tables and relationships
ER_Diagram.md            ER diagram source
ER_Diagram.pdf          ER diagram PDF
PROJECT_REPORT.md       Project report
```

## Requirements

- Windows
- Node.js
- Microsoft SQL Server
- ODBC Driver 17 for SQL Server
- Python 3.11 or newer for the import script

The database must be named `HumanBehaviorDB`.

## Database Setup

1. Create a SQL Server database named `HumanBehaviorDB`.
2. Create the tables according to `sql_schema.txt`.
3. Make sure SQL Server is running with Windows Authentication enabled.
4. Confirm that the SQL Server named-pipe connection used in `backend/server.js` is available.

## Install Backend Dependencies

Open a terminal in the `backend` folder and run:

```bash
npm install
```

## Import CSV Data

The import script is located at `helpers/csv_to_sql.py`. It reads the CSV file and inserts the data into SQL Server.

Run it with:

```bash
python csv_to_sql.py
```

The database connection and tables must be ready before running the import script.

## Start the Backend

Open a terminal in the `backend` folder and run:

```bash
node server.js
```

The API runs at:

```text
http://localhost:3000
```

## Start the Frontend

Open `frontend/index.html` in a browser. The frontend communicates with the backend at `http://localhost:3000`.

## Frontend Environment Configuration

The current frontend is built with plain HTML and JavaScript, so it does not automatically load `.env` files. The API URL is currently defined in `frontend/script.js` through `API_BASE_URL`.

If the backend runs on another host or port, update the API URL in `frontend/script.js` before opening the frontend. Do not place passwords, database credentials, or private API keys in frontend files because browser code is publicly visible.

If environment-based frontend configuration is needed later, use a build tool such as Vite and expose only non-secret values, for example a public API base URL.

## Important Notes

- The current database configuration is designed for local Windows SQL Server usage.
- If your SQL Server connection is different, edit the `dbConfig` object in `backend/server.js` before starting the backend. Update the driver, server address, database name, authentication settings, encryption options, and timeout values as needed.
- The current connection uses SQL Server named pipes, the database `HumanBehaviorDB`, Windows Trusted Authentication, and ODBC Driver 17.
- The backend must be running before using the dashboard.
- Do not publish passwords, API keys, personal data, or local database credentials.
- The SQL analysis panel is intended to use predefined safe queries.

## Documentation

- [Project report](PROJECT_REPORT.md)
- [ER diagram source](ER_Diagram.md)
- [ER diagram PDF](ER_Diagram.pdf)
- [Database schema](sql_schema.txt)
