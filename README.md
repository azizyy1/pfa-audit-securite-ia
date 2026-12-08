# Plateforme d’audit de sécurité applicative assistée par IA

PFA de **Hajar Azizi et Kaoutar Ouajyh** à l’EMSI.

Le premier parcours permet de saisir un nom de projet et de consulter un rapport fictif renvoyé par l’API. Le moteur d’analyse et les recommandations via un modèle préentraîné Microsoft Foundry sont prévus pour la suite.

## Lancement local

Prérequis · Node.js 24, npm et SDK .NET 10.

Dans un premier terminal, à la racine du dépôt :

```bash
dotnet run --project backend/AuditApi.csproj -- --urls http://127.0.0.1:5080
```

Dans un deuxième terminal :

```bash
cd frontend
npm ci
npm run dev
```

Ouvrir [http://localhost:5173](http://localhost:5173). Le proxy de développement transmet les requêtes /api au serveur .NET.

## Vérifications

GitHub Actions vérifie TypeScript, compile l’application React et construit l’API .NET. Les mêmes vérifications se lancent en local avec `npm run build` depuis `frontend/` et `dotnet build backend/AuditApi.csproj` depuis la racine.
