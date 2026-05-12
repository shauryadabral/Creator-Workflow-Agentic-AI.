# CreatorFlow — Deel Creator Partnerships Agent 

**CreatorFlow** is an autonomous AI agent built on the [Lua](https://lua.ai) framework, designed to manage end-to-end creator partnerships for **Deel**. It automates the entire funnel: from discovering and qualifying creators on social media to outreach, reply handling, and scheduling meetings.

## Key Features

- **Autonomous Prospecting**: Searches Instagram, TikTok, and YouTube for creators matching specific niches (Careers, Remote Work, HR, Entrepreneurship, etc.).
- **Smart Qualification**: Automatically qualifies creators based on Deel's brand criteria, engagement levels, and content quality.
- **Automated Outreach**: Generates and sends personalized partnership offers via SendGrid.
- **Intelligent Reply Handling**: Classifies inbound replies, generates follow-ups, and updates the partnership pipeline.
- **Meeting Scheduling**: Coordinates intro calls directly via Google Calendar integration.
- **Pipeline Management**: Tracks the status of every partnership and generates weekly performance reports.
- **Scheduled Workflows**: Runs daily jobs for prospecting, outreach, and follow-ups without manual intervention.

## Tech Stack

- **Framework**: [Lua SDK](https://docs.lua.ai)
- **AI Model**: Google Gemini 2.0 Flash
- **Language**: TypeScript / Node.js
- **Integrations**:
  - Social: RapidAPI (Instagram/TikTok), Apify
  - Outreach: SendGrid
  - Calendar: Google Calendar API

## 🚀 Getting Started

### Prerequisites

- Node.js (v18+)
- [Lua CLI](https://docs.lua.ai/cli) installed
- API Keys for:
  - Lua Cloud
  - Google Gemini (or preferred model)
  - SendGrid
  - Google Cloud Console (Calendar API)
  - RapidAPI & Apify

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/creatorflow-agent.git
   cd creatorflow-agent
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Copy the example environment file and fill in your secrets:
   ```bash
   cp .env.example .env
   ```
   > [!CAUTION]
   > Never commit your `.env` file to version control. It is already included in `.gitignore`.

4. **Build the project:**
   ```bash
   npm run build
   ```

### Running the Agent

You can interact with CreatorFlow using the Lua CLI:

```bash
lua dev
```

To run specific jobs manually:
```bash
lua run job daily-prospecting
```

## 🏗️ Project Structure

```text
├── src/
│   ├── skills/         # Core AI capabilities (Prospecting, Outreach, etc.)
│   ├── jobs/           # Scheduled automated tasks
│   ├── webhooks/       # Incoming events (e.g., Email Replies)
│   ├── tools/          # External API integrations
│   ├── index.ts        # Agent definition & persona
├── lua.skill.yaml      # Lua configuration & skill registration
└── tsconfig.json       # TypeScript configuration
```

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

Built for Deel Creator Partnerships.
