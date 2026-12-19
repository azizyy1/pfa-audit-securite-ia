# Audit IA — Plateforme d'audit de sécurité applicative

Projet PFA — EMSI

Réalisé par Hajar Azizi et Kaoutar Ouajyh.

## Présentation

Audit IA est une plateforme d'analyse de sécurité
applicative assistée par intelligence artificielle.

Elle détecte des problèmes de sécurité à partir de
règles déterministes et génère des recommandations
de remédiation via Microsoft Foundry.

## Application déployée

https://pfa-audit-securite-ia-app-hherdwh4f7bsg6fy.belgiumcentral-01.azurewebsites.net

L'accès peut être limité aux adresses IP autorisées.

## Technologies

| Composant | Technologie |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | ASP.NET Core, .NET 10, C# |
| Base de données | SQLite, Entity Framework Core |
| Intelligence artificielle | Microsoft Foundry |
| Modèle | GPT-4.1 mini |
| CI/CD | GitHub Actions |
| Hébergement | Azure App Service |
| Authentification du déploiement | OIDC |
| Tests automatisés web | Python |

## Fonctionnalités principales

- Audit passif de sites web autorisés.
- Détection des protections HTTP manquantes.
- Classification des constats par gravité.
- Recommandations générées par intelligence artificielle.
- Recommandations locales en cas d'indisponibilité de l'IA.
- Score indicatif de sécurité sur 100.
- Tableau de bord avec graphiques.
- Historique des audits avec recherche et filtres.
- Export des rapports en PDF.
- Sauvegarde persistante de la base SQLite.
- Mode démonstration avec réponse HTTP simulée.

Les modules complémentaires d'analyse JSON et de code
source sont également présents dans le projet.

## Architecture

```mermaid
flowchart TD
    U[Utilisateur] --> F[Frontend React]
    F --> B[API ASP.NET Core]
    B --> W[Analyse HTTP]
    W --> R[Moteur de détection]
    R --> A[Microsoft Foundry - GPT-4.1 mini]
    R --> L[Recommandations locales de secours]
    A --> P[Rapport de sécurité]
    L --> P
    P --> D[(SQLite)]
    P --> F
    F --> E[Export PDF]
    D --> S[Sauvegarde persistante]
```

## Périmètre de l'audit web

Le moteur analyse notamment :

- Utilisation de HTTP ou HTTPS.
- Strict-Transport-Security (HSTS).
- Content-Security-Policy (CSP).
- Protection contre le clickjacking.
- X-Content-Type-Options.
- Referrer-Policy.
- Attributs Secure, HttpOnly et SameSite
  des cookies de session.

L'intelligence artificielle intervient dans la
génération des recommandations. La détection repose
sur les règles implémentées dans le backend.

## Score indicatif de sécurité

Le score commence à 100 points. Une pénalité est
appliquée selon la gravité de chaque constat.

| Gravité | Pénalité |
|---|---:|
| Critique | 30 |
| Élevée | 20 |
| Moyenne | 10 |
| Faible | 5 |

Le score minimum est de 0.

Ce score est un indicateur interne au périmètre testé.
Il ne constitue ni une certification ni une garantie
d'absence de vulnérabilités.

Le score des audits de démonstration est explicitement
identifié comme simulé.

## Installation locale

### Prérequis

- Node.js 24 et npm.
- SDK .NET 10.
- Python 3 pour les tests web.
- Git.

### Backend

```bash
dotnet run --project backend/AuditApi.csproj -- --urls http://127.0.0.1:5080
```

### Frontend

Dans un deuxième terminal :

```bash
cd frontend
npm ci
npm run dev
```

Application locale :

http://localhost:5173

### Configuration Microsoft Foundry

Les paramètres du backend sont :

- Foundry__Endpoint
- Foundry__Deployment
- Foundry__ApiKey

Les clés API doivent rester dans les variables
d'environnement ou les paramètres sécurisés Azure.

Ne jamais enregistrer de clé réelle dans Git.

### Autorisation des sites web

Le paramètre WebsiteAudit__AllowedHosts définit
les noms d'hôtes autorisés à être audités.

Les adresses IP privées et les URL non conformes
sont bloquées dans le fonctionnement normal.

L'analyse n'effectue pas de suivi automatique
des redirections.

## Pipeline CI/CD

```mermaid
flowchart TD
    G[Git Push / Pull Request] --> F[Stage 1 - Frontend React]
    G --> B[Stage 2 - Backend ASP.NET Core]
    F --> T[Stage 3 - Tests et validation]
    B --> T
    T --> C{Tests réussis et push sur main ?}
    C -->|Oui| A[Stage 4 - Déploiement Azure]
    C -->|Non| N[Pas de déploiement]
```

Le pipeline comprend :

1. Installation, audit npm et compilation React.
2. Restauration, audit NuGet et publication .NET.
3. Tests de l'API, historique et régression web.
4. Déploiement automatique sur Azure via OIDC
   après validation de la branche main.

## Protocole d'évaluation

Les tests de régression sont disponibles dans :

evaluation/web_regression.py

| ID | Scénario | Résultat attendu |
|---|---|---|
| T01 | Protections absentes | 5 constats |
| T02 | Protections actives | 1 constat HTTP local |
| T03 | URL invalide | HTTP 400 |
| T04 | URL privée | Requête bloquée |
| T05 | Cookies non protégés | 7 constats |
| T06 | Cookies protégés | 1 constat HTTP local |
| T07 | Site indisponible | HTTP 502 |
| T08 | Redirection HTTPS | Redirection détectée |
| T09 | Erreur HTTP 500 du site | HTTP 422 de l'API |
| T10 | Foundry indisponible | Recommandations locales |

Ces tests sont intégrés au Stage 3 de GitHub Actions.

Ils utilisent un serveur HTTP de test isolé sur
l'adresse locale 127.0.0.1:8081.

Le mode WebsiteAudit__AllowLocalTest est réservé
aux tests locaux et à la CI, jamais à la production.

## Évaluation du score

Résultats observés lors des tests contrôlés :

| Scénario | Constats | Score |
|---|---:|---:|
| Site sans protections | 5 | 65/100 |
| Site avec protections | 1 | 95/100 |
| Cookies et en-têtes non protégés | 7 | 50/100 |
| Cookies et en-têtes protégés | 1 | 95/100 |

## Mesures de performance

Trois requêtes de démonstration ont été exécutées
sur Azure le 19 décembre 2026 avec Microsoft Foundry actif.

| Essai | Durée | Statut HTTP |
|---|---:|---:|
| 1 | 16,43 s | 200 |
| 2 | 16,45 s | 200 |
| 3 | 15,39 s | 200 |

Temps moyen observé : 16,09 secondes.

Ces résultats constituent une mesure préliminaire
sur trois requêtes, et non un test de charge.

## Limites

- Audit passif limité aux protections implémentées.
- Pas de garantie de détection exhaustive.
- Recommandations IA nécessitant une validation humaine.
- Dépendance à la disponibilité de Microsoft Foundry.
- Performances dépendantes du réseau et du modèle IA.
- Audit réservé aux sites explicitement autorisés.

## Auteurs

- Hajar Azizi
- Kaoutar Ouajyh

EMSI — Projet de fin d'année
