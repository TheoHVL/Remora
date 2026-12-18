<p align="center">
  <img src="apps/desktop/resources/logo.svg" alt="" width="320" />
</p>

# Remora

[![CI](https://github.com/TheoHVL/Remora/actions/workflows/ci.yml/badge.svg)](https://github.com/TheoHVL/Remora/actions/workflows/ci.yml)

> Remora s'accroche à n'importe quel ordinateur, où qu'il soit, pour l'aider à distance.

Remora est une application de **prise en main à distance** multiplateforme (Windows et Linux, macOS prévu après la v1) : un technicien voit l'écran d'un poste distant et le contrôle à la souris et au clavier, de façon **sécurisée** et **par Internet**.

> 🚧 **Projet en cours de développement** : voir la [roadmap](ROADMAP.md).

## Fonctionnalités

Disponibles :

- Partage d'écran et contrôle à distance (souris, clavier), mode **affichage seul** choisi par la personne aidée
- Connexion par ID et mot de passe à usage unique, avec **accord explicite** de la personne aidée
- Fonctionnement par Internet (WebRTC + relais TURN)
- Comptes techniciens : connexion obligatoire pour prendre la main, nom vérifié affiché à la personne aidée, journal des sessions sur le serveur
- **Arrêt d'urgence** côté personne aidée (Ctrl+Alt+Q)
- Son de l'ordinateur distant (Windows), avec bouton muet et réglage du volume
- Presse-papiers partagé (texte), que la personne aidée peut couper à tout moment
- **Transfert de fichiers** du technicien vers le poste aidé (2 Go au plus), accepté fichier par fichier par la personne aidée
- Historique des sessions dans l'application, des deux côtés, et ID permanent pour chaque poste
- Plein écran, interface en français et en anglais, thème clair ou sombre

Prévues pour la v1 :

- Transfert de fichiers dans l'autre sens (du poste aidé vers le technicien)
- Raccourcis système (touche Windows, Alt+Tab…) dans la barre d'outils

Après la v1 : macOS, accès sans surveillance, multi-écrans, chat.

## Stack technique

| Partie                | Technologies                                      |
| --------------------- | ------------------------------------------------- |
| Application de bureau | Electron, TypeScript, WebRTC, libnut              |
| Serveur               | Node.js, TypeScript, WebSocket, SQLite, argon2    |
| Infrastructure        | Docker Compose, Caddy (HTTPS), coturn (STUN/TURN) |
| Qualité               | Vitest, ESLint, Prettier, GitHub Actions          |

## Développement

Prérequis : Node.js 22 ou plus récent.

```bash
npm install            # dépendances de tout le monorepo
npm run dev:server     # serveur de signalisation (port 8080)
npm run dev:desktop    # application de bureau, en mode développement
npm test               # tests unitaires et d'intégration
```

Pour prendre le contrôle d'un poste, il faut un **compte technicien** sur le serveur. En développement, créer un compte local (le mot de passe est demandé, 12 caractères minimum) :

```bash
npm run server-cli -- create-user alice "Alice Martin"
```

Autres commandes : `list-users`, `delete-user <identifiant>`, `list-sessions` (journal des sessions). La base de données est créée dans `apps/server/data/`, ignorée par Git. Sur le serveur en production, voir [docs/deploiement.md](docs/deploiement.md#7-comptes-techniciens).

L'application se connecte par défaut à `ws://localhost:8080`. Une autre adresse peut être choisie dans **Réglages → Serveur** (par exemple `ws://192.168.1.9:8080` sur un réseau local, ou `wss://…` pour un serveur sur Internet), ou fixée au moment du build avec la variable `VITE_SIGNALING_URL`.

### Installateurs

```bash
npm run dist:desktop   # installateur du système courant, dans apps/desktop/release/
```

- Windows : `.exe` (NSIS) · Linux : `.deb` et `.AppImage`
- Chaque système construit son propre installateur (le module natif libnut ne se compile pas d'un système à l'autre).
- Le workflow GitHub Actions **Installers** les construit sur les deux systèmes : lancement manuel depuis l'onglet _Actions_, ou automatique à chaque tag `v*`.
- Les installateurs ne sont pas signés : Windows (SmartScreen) affiche un avertissement au premier lancement.

### Serveur sur Internet

Le dossier `deploy/` contient tout le nécessaire pour installer le serveur sur une VM Linux avec Docker Compose : serveur de signalisation, Caddy (HTTPS et `wss://`) et coturn (STUN/TURN). La procédure complète est décrite dans [docs/deploiement.md](docs/deploiement.md).

Les données personnelles traitées (comptes, journal des sessions, historique du poste), leur durée de conservation et les droits des personnes sont décrits dans [docs/donnees-personnelles.md](docs/donnees-personnelles.md).

## Licence

[MIT](LICENSE)
