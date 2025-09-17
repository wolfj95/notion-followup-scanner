# Notion Follow-up Scanner

Automatically scans your Notion workspace for follow-up items and adds them to a central database.

## Features

- Scans all pages in your Notion workspace
- Identifies headers that indicate follow-up sections (e.g., "Follow up", "Action items", "Next steps")
- Extracts list items under these headers
- Adds them to a centralized follow-up database
- Prevents duplicates
- Automated daily scanning via GitHub Actions

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Create a `.env` file or set environment variables:

```bash
NOTION_API_KEY=your_notion_integration_token
FOLLOW_UP_DATABASE_ID=your_database_id
```

### 3. GitHub Secrets Configuration

For automated scanning via GitHub Actions, add these secrets to your repository:

1. Go to your GitHub repository
2. Navigate to Settings > Secrets and variables > Actions
3. Click "New repository secret" and add:
   - `NOTION_API_KEY`: Your Notion integration token
   - `FOLLOW_UP_DATABASE_ID`: The ID of your follow-up database

### Getting Your Notion API Key

1. Go to [Notion Integrations](https://www.notion.so/my-integrations)
2. Click "New integration"
3. Give it a name and select your workspace
4. Copy the "Internal Integration Token"

### Getting Your Database ID

1. Open your follow-up database in Notion
2. Copy the URL - the database ID is the 32-character string in the URL
3. Example: `https://notion.so/271b6d8340148013afb7e1edbd16574c` → ID is `271b6d8340148013afb7e1edbd16574c`

## Usage

### Manual Scan

```bash
npm run scan
```

### Automated Scanning

The GitHub Actions workflow runs daily at 9 AM UTC. You can also trigger it manually:

1. Go to your repository's Actions tab
2. Select "Scan Notion Follow-ups"
3. Click "Run workflow"

## Target Headers

The scanner looks for these header patterns (case insensitive):

- Follow up / Followup / Follow ups / Follow-up / Follow-ups
- Things to check out / To check out
- Action items
- Todo / To do
- Next steps

## Database Schema

The follow-up database includes these properties:

- **Task** (Title): The follow-up item text
- **Source Page** (Rich Text): Name of the source page
- **Source URL** (URL): Link to the source page
- **Date Added** (Created Time): When the item was added
- **Status** (Select): New, In Progress, Done
- **Original Text** (Rich Text): The raw text from the list item