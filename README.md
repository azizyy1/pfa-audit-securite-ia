# Plateforme d’audit de sécurité applicative assistée par IA

Projet de fin d’année réalisé par **Kaoutar Ouajyh et Hajar Azizi** à l’EMSI.

Le projet vise à aider les développeurs à comprendre les problèmes de sécurité relevés dans leurs applications et à choisir des corrections. Le moteur d’analyse produit des constats. Microsoft Foundry est prévu pour expliquer chaque constat et proposer une correction en français à partir d’un contexte dont les valeurs sensibles ont été masquées.

## État du projet

Le dépôt contient le squelette de l’application Next.js et le workflow d’intégration continue. Les fonctions d’analyse, l’intégration Microsoft Foundry et le déploiement en préproduction sont à réaliser.

## Périmètre prévu

| Entrée | Analyse prévue |
| --- | --- |
| Code source d’une application web | Analyse statique du code, des dépendances et de la configuration. |
| URL d’un site autorisé | Observation passive des réponses HTTP et de leurs en-têtes de sécurité. |
| Fichier APK Android | Analyse statique du manifeste, des permissions et des paramètres accessibles. |

Le rapport doit présenter les constats, leurs éléments justificatifs et les recommandations associées. L’utilisateur pourra comparer deux analyses pour suivre les corrections.

## Lancement local

Prérequis · Git, Node.js 24 et npm.

```bash
git clone https://github.com/azizyy1/pfa-audit-securite-ia.git
cd pfa-audit-securite-ia
npm ci
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000).

## Technologies

- **Application** · TypeScript, React et Next.js.
- **Styles** · Tailwind CSS.
- **Recommandations IA prévues** · Microsoft Foundry.
- **Intégration continue** · GitHub Actions.

## Vérifications locales et CI

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Le workflow [CI Next.js](.github/workflows/ci.yml) installe les dépendances et effectue les vérifications ESLint, TypeScript et de compilation sur les pull requests et les pushs vers `main`. Les exécutions sont visibles dans l’onglet [Actions](https://github.com/azizyy1/pfa-audit-securite-ia/actions).
