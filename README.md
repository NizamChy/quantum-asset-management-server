# Quantum Asset Management API

[![CI](https://github.com/NizamChy/quantum-asset-management-server/actions/workflows/ci.yml/badge.svg)](https://github.com/NizamChy/quantum-asset-management-server/actions/workflows/ci.yml)

REST API for [Quantum Asset Management](https://quantum-asset.web.app), where employees request company assets and HR approves them.

**[Live site](https://quantum-asset.web.app)** · **[Client repository](https://github.com/NizamChy/quantum-asset-management-client)**

## Features

- **Verified sign-in:** Firebase ID tokens are checked on the server for every request.
- **Roles:** only verified emails can be admins. An admin can promote other users.
- **Stock that adds up:** approved requests lower the available count, returns raise it again.
- **Input validation:** Zod checks every request body.
- **Rate limiting:** write requests are limited per user, counted in MongoDB.
- **Restricted origins:** browsers may call the API only from the site itself and local development.

Built with Node.js 22, TypeScript, Express 5, MongoDB, `jose` and Zod. Hosted on Vercel.

## Getting started

```bash
git clone https://github.com/NizamChy/quantum-asset-management-server.git
cd quantum-asset-management-server
npm install
cp .env.example .env
npm run dev
```

Fill in `.env` before starting. The API runs at `http://localhost:5000`.

| Variable              | Required                 | Description                                   |
| --------------------- | ------------------------ | --------------------------------------------- |
| `MONGODB_URI`         | Yes                      | MongoDB connection string                     |
| `DB_USER`, `DB_PASS`  | Instead of `MONGODB_URI` | Login for the project's original cluster      |
| `DB_NAME`             | No                       | Database name, `quantumAssetDB` by default    |
| `ADMIN_EMAILS`        | For the first admin      | Comma-separated emails that are always admins |
| `FIREBASE_PROJECT_ID` | No                       | Firebase project of the sign-in tokens        |
| `PORT`                | No                       | Local port, `5000` by default                 |

## API reference

Requests need a Firebase ID token in the header: `Authorization: Bearer <token>`.

| Method   | Path              | Access    | Description                                            |
| -------- | ----------------- | --------- | ------------------------------------------------------ |
| `GET`    | `/assets`         | Signed in | List assets with their available count                 |
| `GET`    | `/assets/:id`     | Signed in | Get one asset                                          |
| `POST`   | `/assets`         | Admin     | Add an asset                                           |
| `PUT`    | `/assets/:id`     | Admin     | Update an asset                                        |
| `DELETE` | `/assets/:id`     | Admin     | Delete an asset that nobody has to return              |
| `GET`    | `/requests/mine`  | Signed in | List your requests                                     |
| `POST`   | `/requests`       | Signed in | Request an asset: `{ "assetId": "..." }`               |
| `DELETE` | `/requests/:id`   | Signed in | Cancel your waiting request                            |
| `GET`    | `/requests`       | Admin     | List all requests                                      |
| `PATCH`  | `/requests/:id`   | Admin     | Set the status to `approved`, `rejected` or `returned` |
| `GET`    | `/me`             | Signed in | Record the account and tell whether you are an admin   |
| `GET`    | `/users`          | Admin     | List users                                             |
| `PATCH`  | `/users/:id/role` | Admin     | Set the role to `admin` or `employee`                  |
| `DELETE` | `/users/:id`      | Admin     | Remove a user's record and role                        |
| `GET`    | `/health`         | Public    | Check the API and its database                         |

## Checks

`npm test`, `npm run lint`, `npm run typecheck` and `npm run format:check` also run on every pull request.
