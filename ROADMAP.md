# Roadmap : Remora

> **Remora** : s'accroche à n'importe quel ordinateur, où qu'il soit, pour l'aider à distance.
> Développement : du 24 novembre au 18 décembre 2026 pour la version **0.9.0** (fin du stage, environ 4 semaines hors mercredis), puis jusqu'à la version **1.0.0**
> Auteur : [TheoHVL](https://github.com/TheoHVL)

---

## 1. Présentation

Remora est une application de prise en main à distance (dans l'esprit d'AnyDesk ou TeamViewer) **utilisable par Internet**. Elle s'adresse :

- aux équipes de support informatique, pour aider des employés **et des clients externes** ;
- à toute organisation qui souhaite **héberger elle-même** sa solution de prise en main à distance.

### Principes

- **Multiplateforme** : Windows et Linux (macOS après la v1).
- **Sécurité par défaut** : accord explicite de la personne aidée, flux chiffré de bout en bout, comptes obligatoires pour les techniciens.
- **Auto-hébergeable** : un seul serveur Linux avec Docker suffit à faire fonctionner l'ensemble.
- **Open source** : code sous licence MIT.

---

## 2. Choix techniques

| Domaine                    | Choix                                  | Pourquoi                                                 |
| -------------------------- | -------------------------------------- | -------------------------------------------------------- |
| Langage                    | **TypeScript 6** partout               | Typage statique : erreurs détectées à la compilation     |
| Organisation du code       | **Monorepo** (npm workspaces)          | Client, serveur et types partagés dans un seul repo      |
| Appli de bureau            | **Electron** + electron-vite           | Multi-OS, WebRTC intégré, même langage que le serveur    |
| Vidéo + données temps réel | **WebRTC**                             | Vidéo compressée, chiffrement DTLS, passage du NAT (ICE) |
| Souris / clavier           | **libnut** (`@nut-tree-fork/libnut-*`) | Simulation des entrées sur les 3 OS, sans dépendances    |
| Serveur                    | **Node.js + ws**                       | WebSocket : signalisation et connexion des techniciens   |
| Base de données            | **SQLite** (`node:sqlite`)             | Intégrée à Node.js, aucun serveur ni module natif        |
| Validation des messages    | **zod**                                | Vérification à l'exécution de tout message reçu          |
| Mots de passe              | **argon2id**                           | Algorithme de hachage recommandé (OWASP)                 |
| Authentification           | **Jeton de session** opaque            | Stocké haché sur le serveur, révocable à tout moment     |
| Relais réseau              | **coturn** (STUN + TURN)               | Traversée des NAT et relais quand le direct est bloqué   |
| HTTPS / WSS                | **Caddy** + Let's Encrypt              | Certificats gratuits et automatiques                     |
| Déploiement serveur        | **Docker Compose**                     | Serveur, coturn et Caddy lancés en une commande          |
| Tests                      | **Vitest**                             | Rapide, natif TypeScript                                 |
| Qualité                    | ESLint + Prettier + **GitHub Actions** | CI à chaque push / PR                                    |
| Installateurs              | **electron-builder**                   | `.exe`, `.AppImage` / `.deb`                             |

### Hébergement

- Le serveur s'installe sur **n'importe quelle VM Linux** avec Docker.
- Une vraie VM est nécessaire : coturn a besoin de ports **UDP**, que les hébergeurs « PaaS » (Render, etc.) ne fournissent pas.
- Instance de démonstration : VM **Azure** (offre Azure for Students : 100 $ de crédit sur 12 mois, sans carte bancaire), taille B2ats_v2 (2 vCPU, 1 Go de RAM, environ 9 $/mois), avec le nom de domaine gratuit fourni par Azure (`*.cloudapp.azure.com`).
- L'offre étudiante n'autorise que quelques régions : l'instance est en **Spain Central** (Madrid), dans l'Union européenne.
- Oracle Cloud Always Free (gratuit sans limite de durée) reste une alternative. Avec Docker Compose, changer d'hébergeur ne demande que quelques minutes.

---

## 3. Architecture cible

```
                         ┌──────────────── VPS (Docker Compose) ────────────────┐
                         │  Caddy (HTTPS/WSS)                                    │
                         │     └─► Serveur Node.js : comptes + signalisation     │
                         │            └─► SQLite (comptes, postes, journaux)     │
                         │  coturn (STUN/TURN, UDP 3478 + plage de relais)       │
                         └───────────────────────────────────────────────────────┘
                               ▲  wss://  (ID, mise en relation, SDP/ICE)  ▲
                               │                                           │
   Poste TECHNICIEN ───────────┘                                           └────────── Poste CLIENT
   (connecté à son compte)        ◄═══════ WebRTC chiffré (DTLS-SRTP) ══════►    (aucun compte requis)
                                   vidéo · souris/clavier · presse-papiers
                                   fichiers · chat  (direct, ou via TURN)
```

```
remora/
├── apps/
│   ├── desktop/        # Electron (main, preload, renderer)
│   └── server/         # API + signalisation
├── packages/
│   └── shared/         # Types et schémas zod du protocole (partagés)
├── deploy/             # docker-compose.yml, Caddyfile, turnserver.conf
├── docs/               # Architecture, protocole, sécurité, captures
└── .github/workflows/  # CI
```

### Rôles

- **Client** (la personne aidée) : télécharge l'appli, communique son ID et son mot de passe, accepte la demande. Pas de compte nécessaire.
- **Technicien** : doit être **connecté à un compte** pour lancer une prise en main. C'est la sécurité principale pour une appli exposée sur Internet.
- **Admin** : crée les comptes techniciens (en ligne de commande sur le serveur) et consulte le journal des sessions.

---

## 4. Planning par phases

Légende des priorités : 🟥 **indispensable** · 🟧 **important** · 🟨 **bonus si le temps le permet**

### Phase 0 : Fondations (24 → 27 nov.)

Objectif : un dépôt outillé (typage, lint, tests, CI) prêt à accueillir le code.

- 🟥 Créer le repo, `README`, `.gitignore`, licence MIT
- 🟥 Monorepo npm workspaces : `apps/desktop`, `apps/server`, `packages/shared`
- 🟥 TypeScript (`tsconfig` de base partagé), ESLint, Prettier
- 🟥 Vitest + un premier test
- 🟥 CI GitHub Actions : lint + typecheck + tests à chaque push et PR
- 🟧 GitHub Projects : un ticket (issue) par tâche de cette roadmap, un _milestone_ par phase
- 🟧 Serveur de démonstration : réservation de la VM et du domaine

---

### Phase 1 : Cœur de la prise en main (30 nov. → 4 déc.)

Objectif : première version fonctionnelle de la prise en main, sur réseau local.

- 🟥 `shared` : définir le **protocole** (types + schémas zod pour chaque message)
- 🟥 Serveur de signalisation : ID, mise en relation, relais SDP/ICE, limite de tentatives + tests
- 🟥 Electron : structure main / preload / renderer, `contextIsolation`, CSP
- 🟥 Capture d'écran + flux vidéo WebRTC
- 🟥 Canal de données : souris (coordonnées normalisées) et clavier (caractères, indépendants de la disposition du clavier)
- 🟥 Simulation de la souris et du clavier dans un **processus dédié sans fenêtre**, relié directement à la page (évite un interblocage sous Windows)
- 🟥 Sécurité de base : mot de passe aléatoire à usage unique vérifié par l'hôte, **fenêtre de consentement** (compte à rebours, refus par défaut), **bandeau** de session, relâcher les touches en fin de session
- 🟧 **Mode affichage seul / contrôle**, choisi par l'hôte et modifiable pendant la session (les commandes sont filtrées sur le poste contrôlé)
- 🟧 Notification système à chaque demande de connexion
- 🟧 Gestion des erreurs et reconnexion automatique au serveur
- 🟧 Outils de diagnostic : panneau de statistiques (images/s, délai, pertes) et journal des commandes reçues
- 🟧 Écran d'accueil propre (UI)
- 🟧 Interface disponible en français et en anglais (i18n)
- 🟧 Passe de design :
  - ✅ identité visuelle : logo (silhouette effilée du rémora), icône de l'appli, palette bleu océan / vert d'eau
  - ✅ barre d'outils du technicien, **mode plein écran** (plein écran de la fenêtre : la touche Échap reste envoyée au poste distant)
  - ✅ bouton 👁️ pour afficher le mot de passe en cours de saisie
  - ✅ choix de la langue et du thème (clair / sombre / système), appliqué sans redémarrer et mémorisé entre deux lancements

**Livrable :** une démo entre deux PC du même réseau. ✅ Validé entre Ubuntu et Windows 10, dans les deux sens.

---

### Phase 2 : Passage sur Internet (7 → 8 déc.)

Objectif : faire fonctionner l'appli entre deux réseaux différents (ex : Wi-Fi + partage 4G).

- ✅ VM : sécurisation de base (SSH par clé uniquement, pare-feu Azure limité aux ports utiles, mises à jour de sécurité automatiques). `ufw` n'est pas utilisé : Docker contourne ses règles.
- ✅ Domaine + **Caddy** → `wss://` avec certificat Let's Encrypt
- ✅ **coturn** avec **identifiants TURN temporaires** : générés par le serveur pour chaque session, valables 12 heures, jamais écrits dans l'appli. Le panneau de diagnostic indique si la vidéo passe en direct ou par le relais.
- ✅ Docker Compose pour tout lancer (procédure dans `docs/deploiement.md`)
- ✅ Configuration de l'appli (URL du serveur) sans valeur codée en dur
- 🟧 Indicateur de qualité dans l'appli : connexion directe ou relayée, ping, images/s (base posée par le panneau de diagnostic)
- 🟧 Mesurer et réduire le délai d'affichage au démarrage de la vidéo (~10 s observées sur un PC lent)
- 🟨 Message clair si le port du serveur est déjà utilisé
- 🟨 Déploiement automatique du serveur depuis GitHub Actions

**Livrable :** prise en main fonctionnelle entre deux réseaux différents.

---

### Phase 3 : Comptes et identité des postes (14 → 15 déc.)

Objectif : contrôler qui peut se connecter, avant toute exposition publique.

- ✅ Base SQLite (intégrée à Node.js, aucun module natif) : comptes et jetons de connexion. Table `devices` (ID permanent) ajoutée le 18 déc.
- ✅ Connexion technicien par le WebSocket : mot de passe haché avec argon2id, puis **jeton de session** de 7 jours (stocké haché, révocable : plus simple et plus sûr qu'un JWT ici). Blocage du compte pendant 5 minutes après 10 échecs.
- ✅ Seul un **technicien connecté** peut lancer une demande de connexion. L'appli garde le jeton chiffré par le système (DPAPI sous Windows, Secret Service sous Linux), et ne l'envoie qu'au serveur qui l'a donné.
- ✅ **Déconnexion d'urgence** côté hôte : **Ctrl+Alt+Q** coupe la session immédiatement, même si le technicien a la souris ou que Remora est caché. Le raccourci n'est actif que pendant une session et n'est affiché que s'il fonctionne.
- ✅ Le nom affiché à la personne aidée vient du **compte vérifié** du technicien (protection contre les arnaques au faux support)
- ✅ **ID permanent** pour chaque poste (18 déc.) : au premier lancement, l'appli crée une clé secrète de 256 bits, chiffrée par le trousseau du système. Elle l'envoie au serveur (par `wss://`) à chaque connexion, et le serveur rend l'ID associé ; il ne stocke que l'empreinte SHA-256 de la clé. Connaître un ID ne suffit donc pas pour le prendre, et si la même clé est utilisée deux fois en même temps, le second poste reçoit un ID temporaire. Les ID des postes inactifs depuis la durée de conservation sont oubliés. Sans trousseau (certains Linux), l'ID reste le même jusqu'à la fermeture de l'appli.
- ✅ **Renommer = nommer le poste** (18 déc.) : le nom donné dans l'historique s'applique à toutes les sessions du technicien avec ce poste, et aux suivantes. Chaque technicien garde ses propres noms.
- 🟨 Après la v1 : remplacer la clé secrète par une paire de clés Ed25519 (le poste signe un défi), pour que le serveur ne voie jamais la clé elle-même.
- ✅ **Journal des sessions** : qui, quel poste, début, fin, durée (`list-sessions`)
- ✅ Gestion des comptes en ligne de commande sur le serveur : `create-user`, `list-users`, `delete-user`

---

### Phase 4 : Fonctionnalités de confort (15 → 17 déc.)

Par ordre de priorité :

- ✅ **Son** de l'ordinateur distant (Windows) : bouton muet et réglage du volume côté technicien, bandeau « Votre écran et le son sont partagés » côté hôte. Si le son ne peut pas être capturé, l'écran seul est partagé. Sous Linux, la capture du son système n'est pas disponible : limite documentée.
- ✅ **Presse-papiers partagé** (texte, dans les deux sens), activable ou désactivable à tout moment par la personne aidée. Seul ce qui est copié pendant la session est partagé, jamais le contenu déjà présent ; textes limités à 50 000 caractères
- ✅ **Historique des sessions dans l'appli**, des deux côtés : le technicien voit ses sessions (journal du serveur), la personne aidée voit qui s'est connecté à son poste, quand et combien de temps (enregistré sur son PC, sans compte, effaçable). Les dernières sessions s'affichent dans « Activité récente » sur l'accueil, toutes dans le panneau « Tout l'historique ».
- ✅ **Nom des postes** : le nom de l'ordinateur aidé n'est envoyé au technicien **qu'après l'accord** de la personne aidée. Le technicien peut aussi donner un nom à chaque session (« Mme Dupont - imprimante »), affiché à la place du nom de l'ordinateur. Le nom est attaché à la session et non à l'ID, qui change à chaque lancement de l'appli.
- ✅ **Données personnelles** : durée de conservation (journal du serveur : 365 jours par défaut, historique du poste : 50 sessions et 365 jours), information dans la fenêtre d'accord (« rien n'est enregistré »), document `docs/donnees-personnelles.md`
- ✅ **Transfert de fichiers**, du technicien vers le poste aidé (18 déc.) : bouton dans la barre d'outils ou glisser-déposer sur l'écran distant. Le fichier passe par un second canal WebRTC (binaire, chiffré, jamais par le serveur), en morceaux de 32 Kio avec contrôle du débit (`bufferedAmount`), pour ne pas ralentir la souris ni la vidéo. La personne aidée **accepte chaque fichier** (refus automatique après 60 s), voit la progression et peut arrêter. Le fichier est enregistré dans Téléchargements par le processus principal : nom nettoyé (pas de dossier, pas de caractère interdit), jamais d'écrasement (« rapport (1).pdf »), fichier incomplet supprimé, marque « téléchargé d'Internet » sous Windows (SmartScreen). 2 Go au plus, un fichier à la fois. Les fichiers envoyés et reçus s'affichent dans « Fichiers », des deux côtés.
- ✅ **Transfert dans l'autre sens**, du poste aidé vers le technicien (18 déc.) : bouton « Envoyer un fichier » dans le bandeau. Mêmes messages et mêmes protections dans les deux sens ; celui qui reçoit accepte toujours. Un seul transfert à la fois par session, quel que soit son sens.
- ✅ **Raccourcis système** (18 déc.) : menu dans la barre d'outils du technicien pour les touches que son propre système garde pour lui (touche Windows, Win+D, Win+E, Win+R, Alt+Tab, Alt+F4, Ctrl+Maj+Échap, Impr. écran). Envoyés comme des touches ordinaires (appui dans l'ordre, relâchement dans l'ordre inverse) : le poste aidé les refuse en mode affichage seul. Ctrl+Alt+Suppr n'est pas proposé, Windows l'ignore quand un programme le simule : le menu l'explique et renvoie vers Ctrl+Maj+Échap.
- 🟨 Masquer le curseur distant et n'afficher que le curseur local (latence perçue plus faible)
- 🟨 Ctrl+Alt+Suppr (nécessite un service Windows), réglage de qualité vidéo

---

### Phase 5 : Accès sans surveillance (reportée après la v1) ⚠️ sensible

> Fonction sensible : elle est reportée après la v1 pour être conçue sans précipitation, une fois les comptes (phase 3) éprouvés.

Objectif : se connecter à un poste sans que personne ne clique sur « Accepter » (serveurs, PC le soir).

- 🟧 Option **désactivée par défaut**, activable seulement sur le poste lui-même
- 🟧 Mot de passe d'accès dédié et robuste, stocké **haché** (argon2id) sur le poste
- 🟧 Réservé aux techniciens connectés, éventuellement à une liste de techniciens autorisés
- 🟧 Le bandeau de session reste **toujours visible**, et chaque accès est journalisé
- 🟨 Lancement automatique au démarrage du système

> ⚠️ Sous **Wayland** (Ubuntu récent), le système demande à chaque session quel écran partager : l'accès sans surveillance y est impossible sans quelqu'un devant l'écran. Décision à prendre : le limiter à Windows et Linux sous X11, et documenter la limite.

---

### Méthode pour la suite

Deux habitudes réduisent le risque de la dernière semaine :

- **Installateurs essayés tôt** : un premier `.exe` (Windows) et un premier `.deb` (Linux) sont construits dès le 4 décembre. Les difficultés d'empaquetage (module natif libnut, icônes, raccourcis) apparaissent ainsi bien avant le 17.
- **Documentation au fil de l'eau** : chaque Pull Request met à jour la partie de la documentation qui la concerne (`docs/deploiement.md` en phase 2, `docs/securite.md` en phase 3…). Le 18 décembre est réservé à la relecture et à la démo.

---

### Phase 6 : Finitions et livraison (17 → 18 déc.)

- 17 déc. : passe de design, installateurs et tests sur les deux systèmes
- 18 déc. : gel du code à 13 h, puis documentation, démo et version **v0.9.0**
- Ensuite : fin des fonctions prévues, tests complets et version **v1.0.0**

- 🟥 Installateurs Windows / Linux (electron-builder), construits par la CI sur les 2 systèmes
- ✅ **Refonte du design** « le rémora et le requin » (remplace le premier essai de style « Aero ») : le grand bloc vert d'eau représente ce poste, le module du technicien s'accroche à sa coupe en diagonale et le logo sert de ventouse. Polices libres incluses (Unbounded, Onest), thèmes clair et sombre, fenêtre d'accord avec la liste de ce que le technicien pourra faire. Détails dans `docs/design.md`.
- ✅ **Liste des raccourcis clavier** dans un petit menu (bouton clavier en haut à droite ou touche F1). Elle remplace le rappel de Ctrl+Alt+Q sur l'accueil ; ce raccourci reste affiché dans la fenêtre d'accord et dans le bandeau pendant la session.
- 🟥 Documentation : `README` (installation, usage), `docs/architecture.md`, `docs/protocole.md`, `docs/securite.md`
- 🟥 Captures d'écran / GIF de démo
- 🟥 Démo + guide de déploiement et de maintenance (`docs/deploiement.md`)
- 🟧 Finitions de l'interface : états vides, messages d'erreur, accessibilité (clavier, contrastes)
- 🟧 `SECURITY.md` : comment signaler une faille en privé
- 🟧 **Systèmes supportés** documentés (versions minimales de Windows et Linux)
- 🟧 Configuration VS Code partagée (`.vscode/launch.json`, extensions recommandées) et fins de ligne fixées dans Git (`.gitattributes`)
- 🟨 Tester une chaîne de connexions (PC 1 → PC 2 → PC 3)
- 🟧 Tag de version `v0.9.0` + _release_ GitHub avec les installateurs (18 déc.), puis `v1.0.0`

> Note : les installateurs **non signés** affichent un avertissement (SmartScreen sous Windows). La signature de code (payante) est hors périmètre de la v1 : la limite est documentée.

---

## 5. Conventions de développement

### Git

- Branche `main` toujours fonctionnelle. Une branche par tâche : `add/signaling-server`, `fix/key-release`…
- Une **Pull Request** par tâche, avec la CI verte avant de fusionner.
- Convention de commits : `[TYPE] : explication`
  - `[INIT] : project setup` : initialisation
  - `[ADD] : signaling server` : nouvelle fonctionnalité ou nouveau fichier
  - `[UPDATE] : rate limiting on connect requests` : amélioration de l'existant
  - `[FIX] : release pressed keys when session ends` : correction de bug
  - `[DEL] : remove unused prototype files` : suppression
  - `[REFACTO] : split renderer into modules` : réorganisation sans changer le comportement
  - `[DOC] : explain NAT traversal` : documentation
  - `[TEST] : protocol schemas` : tests
  - `[CONF] : eslint and prettier` : configuration et outillage
- Petits commits fréquents, chacun avec **une seule intention**.

### Définition de « terminé » pour une tâche

- [ ] Le code compile, le lint et les tests passent (CI verte)
- [ ] La fonctionnalité a été testée à la main
- [ ] Le code a été relu (Pull Request)
- [ ] La doc est à jour si besoin

---

## 6. Risques identifiés

| Risque                                                                                      | Impact                          | Parade                                                             |
| ------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------ |
| Planning serré (4 semaines, 6 phases)                                                       | Fonctions inachevées            | Priorités 🟥 d'abord, les 🟨 sautent en premier                    |
| Wayland (Linux) bloque la capture et la simulation des entrées                              | Linux limité                    | Cibler X11, documenter la limite                                   |
| Wayland impose le choix de l'écran à chaque session                                         | Pas d'accès sans surveillance   | Accès sans surveillance limité à Windows et X11                    |
| Écrans UAC / appli lancée en admin, Gestionnaire des tâches (Windows)                       | Impossible de cliquer dessus    | Documenter. Un service Windows est hors périmètre.                 |
| Capture d'écran très lente sur certains PC Windows (0 à 5 images/s, même dans Edge)         | Image saccadée                  | Documenter, diagnostic de la capture affiché au technicien         |
| TypeScript 7 pas encore supporté par typescript-eslint                                      | Outils de qualité inutilisables | Rester sur TypeScript 6 et migrer quand l'écosystème suivra        |
| Offre d'hébergement gratuit indisponible ou inscription refusée                             | Pas de démo par Internet        | Azure for Students, compte créé avant la phase 2                   |
| Installateurs non signés bloqués sur des postes verrouillés (politique d'entreprise)        | Installation impossible         | Documenter, demander l'accord du service informatique concerné     |
| Appli exposée sur Internet = cible d'attaques                                               | Sécurité                        | Comptes obligatoires, limites de tentatives, consentement, journal |
| Nom du technicien saisi librement (usurpation, faux support)                                | Confiance de la personne aidée  | ✅ Nom issu du compte vérifié (phase 3)                            |
| Le serveur de signalisation pourrait remplacer les clés WebRTC (attaque de l'intermédiaire) | Confidentialité                 | 🟨 Afficher un code de vérification identique sur les deux postes  |

---

## 7. Décisions et questions ouvertes

- [x] Nom de l'application : **Remora**
- [x] Licence : **MIT**, repo public
- [x] TypeScript 6 plutôt que 7 (compatibilité avec typescript-eslint)
- [x] Hébergement de l'instance de démonstration : Azure for Students (inscription à Oracle Cloud refusée par son contrôle anti-fraude)
- [x] Accès sans surveillance, chat, multi-écrans, page admin et double authentification reportés après la v1 (priorité au son, au presse-papiers et aux fichiers)
- [x] Mode affichage seul / contrôle, et partage du presse-papiers : décidés par l'hôte, jamais par le technicien
- [x] macOS retiré du périmètre de la v1, pour concentrer le temps restant sur le son, le presse-papiers et les fichiers : prévu après la v1
- [x] Comptes pour les techniciens uniquement : la personne aidée n'a pas de compte, son historique est enregistré sur son poste
- [x] Livraison en deux temps : **v0.9.0** le 18 décembre (fin du stage), **v1.0.0** une fois toutes les fonctions prévues terminées et testées
- [x] RGPD : le journal des sessions contient des données personnelles. Durée de conservation fixée (365 jours par défaut, réglable) et information des personnes décrite dans `docs/donnees-personnelles.md`
- [x] Langues : code et commentaires en anglais, documentation en français, interface en français et en anglais

---

## 8. Évolutions possibles après la v1

- **Accès sans surveillance** (voir phase 5).
- **Chat** texte pendant la session.
- **Multi-écrans** : liste des écrans, changement à chaud (`replaceTrack`), bonnes coordonnées souris.
- **Page admin** (liste des techniciens et des sessions) et **double authentification** (TOTP) pour les techniciens.
- **Codes d'invitation** pour créer les comptes techniciens : l'admin génère un code à usage unique, le technicien choisit lui-même son mot de passe dans l'appli.
- **macOS** : installateur `.dmg`, permissions (Accessibilité, Enregistrement de l'écran) avec un écran d'aide, raccourci d'urgence ⌘⌥Q, test sur un Mac récent.

- **Module « Maintenance »** : analyse du disque du poste aidé (doublons détectés par empreinte SHA-256, fichiers temporaires, caches, gros fichiers), rapport envoyé au technicien, **validation de la liste par la personne aidée** avant toute suppression, passage par la corbeille et journalisation.
- **Mode jeu / faible latence** : souris relative, son, manette virtuelle. Nécessiterait une capture et un encodage natifs (C/C++).
- **API d'automatisation** (scripts, agents) : uniquement avec consentement explicite, droits limités et journal de chaque action.
- **Signature de code** des installateurs.

---

## 9. Suivi

| Phase                      | Statut                                             |
| -------------------------- | -------------------------------------------------- |
| Prototype JS (exploration) | ✅ fait, sert de référence                         |
| 0 · Fondations             | ✅ terminée le 26 nov.                             |
| 1 · Cœur                   | ✅ terminée le 1er déc., passe de design le 4 déc. |
| 2 · Internet               | ✅ terminée le 11 déc., fluidité vidéo le 14 déc.  |
| 3 · Comptes                | ✅ terminée le 15 déc.                             |
| 4 · Confort                | ⏳ son et presse-papiers ✅ 15 déc., suite le 17   |
| 5 · Sans surveillance      | ⏸️ reportée après la v1                            |
| 6 · Livraison              | ⏳ v0.9.0 le 18 déc., v1.0.0 ensuite               |
