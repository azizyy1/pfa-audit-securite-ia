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

## Vérification d’une configuration JSON

Dans le formulaire, saisir un nom de projet et sélectionner `examples/configuration-demo.json`. Le rapport signale une valeur potentiellement sensible sans la reproduire. Pour comparer, remplacer le contenu du fichier de test par `{"Demo":{}}` dans une copie locale et soumettre cette copie. Le rapport indique alors qu’aucune valeur n’a été relevée par cette règle.

L’API accepte un objet JSON UTF-8 de 64 Kio maximum. Cette vérification locale examine les valeurs textuelles non vides associées aux clés `password`, `apiKey`, `clientSecret`, `accessToken` et `privateKey`, y compris dans les objets imbriqués. Elle peut signaler des valeurs fictives et ne couvre que ces clés. Le fichier n’est ni enregistré ni transmis à Foundry. Utiliser des données fictives pour la démonstration.
