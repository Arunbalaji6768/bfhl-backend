# BFHL Hierarchy Analyzer

REST API + Frontend for processing hierarchical node relationships.

## API

**POST** `/bfhl`

```json
{
  "data": ["A->B", "A->C", "B->D", "X->Y", "Y->Z", "Z->X"]
}
```

### Features
- Validates edge format (`X->Y` where X, Y are single uppercase letters)
- Detects duplicate edges
- Builds tree hierarchies from valid edges
- Detects cycles in connected components
- Calculates tree depth
- Returns structured summary

## Setup

```bash
npm install
npm start
```

Server runs on `http://localhost:3000`

## Tech Stack
- **Backend**: Node.js + Express
- **Frontend**: Vanilla HTML/CSS/JS
- **CORS**: Enabled for cross-origin requests
