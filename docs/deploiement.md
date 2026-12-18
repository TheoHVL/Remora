# Déploiement du serveur

Ce document décrit l'installation du serveur Remora sur une machine Linux accessible par Internet : création de la VM, sécurisation, lancement avec Docker Compose, mise à jour et dépannage.

L'instance de démonstration tourne sur une VM Azure (offre Azure for Students), mais la procédure fonctionne sur n'importe quelle VM Linux avec Docker.

## 1. Vue d'ensemble

Le serveur est composé de trois conteneurs, décrits dans [`deploy/docker-compose.yml`](../deploy/docker-compose.yml) :

| Service  | Rôle                                                                                         | Ports publics                   |
| -------- | -------------------------------------------------------------------------------------------- | ------------------------------- |
| `server` | Serveur de signalisation (ID, mise en relation, échange SDP/ICE)                             | aucun (joignable via Caddy)     |
| `caddy`  | Point d'entrée HTTPS : certificat Let's Encrypt automatique, transmet le `wss://` à `server` | TCP 80, TCP 443                 |
| `coturn` | STUN (découverte de l'adresse publique) et TURN (relais vidéo si le direct est impossible)   | 3478 TCP/UDP, UDP 49160 → 49200 |

```
  Appli ──wss://domaine──▶ Caddy :443 ──▶ server :8080   (réseau Docker interne)
  Appli ──STUN/TURN──────▶ coturn :3478 (+ relais UDP 49160-49200)
```

Fichiers du dossier `deploy/` :

| Fichier              | Contenu                                                                       |
| -------------------- | ----------------------------------------------------------------------------- |
| `docker-compose.yml` | Les trois services, leurs ports, volumes et limites                           |
| `server.Dockerfile`  | Image du serveur de signalisation (compilation TypeScript, puis image légère) |
| `Caddyfile`          | Nom de domaine et redirection vers le serveur                                 |
| `turnserver.conf`    | Configuration de coturn (ports, quotas, adresses interdites)                  |
| `.env.example`       | Modèle des valeurs propres à chaque installation (domaine, secret, IP)        |

## 2. Prérequis

- Une VM Linux 64 bits (Ubuntu 24.04 LTS recommandé), 1 Go de RAM suffit.
- Une **IP publique fixe** et un **nom de domaine** qui pointe dessus.
- Les ports du tableau ci-dessus ouverts dans le pare-feu de l'hébergeur.
- Un accès SSH par clé.

## 3. Créer la VM (exemple : Azure)

1. **Virtual machines → Create → Virtual machine**.
2. **Basics** :
   - Region : une région autorisée par l'abonnement. Avec Azure for Students, la liste est visible dans **Policy → Assignments → Allowed resource deployment regions → Parameters**.
   - Image : **Ubuntu Server 24.04 LTS - x64 Gen2**.
   - Size : **Standard_B2ats_v2** (2 vCPU, 1 Go de RAM, environ 9 $/mois). Si elle est indiquée « Size not available », essayer une autre région autorisée.
   - Authentication type : **SSH public key**, avec une clé existante (`~/.ssh/id_ed25519.pub`).
   - Public inbound ports : **SSH (22)**.
3. **Disks** : **Standard SSD**, « Delete with VM » coché.
4. **Networking** : nouvelle IP publique, NSG **Basic**, « Delete public IP and NIC when VM is deleted » coché.
5. **Management** : Auto-shutdown **désactivé** (le serveur doit tourner en continu).
6. **Review + create**, puis **Create**.

Après la création :

- **IP fixe** : l'IP publique « Standard » d'Azure est statique par défaut (à vérifier dans **IP → Configuration → Assignment : Static**).
- **Nom de domaine** : dans **IP → Configuration → DNS name label**, choisir un nom neutre (il sera public). Azure fournit alors `<nom>.<region>.cloudapp.azure.com`.
- **Pare-feu** : dans **VM → Networking → Network settings → Create port rule → Inbound port rule**, ajouter :

| Name               | Destination port ranges | Protocol |
| ------------------ | ----------------------- | -------- |
| `allow-web`        | `80,443`                | TCP      |
| `allow-turn`       | `3478`                  | Any      |
| `allow-turn-relay` | `49160-49200`           | UDP      |

- **Budget** (recommandé) : **Subscriptions → Azure for Students → Budgets → Add**, avec une alerte e-mail sur le coût réel et sur le coût prévu.

## 4. Préparer la VM

Connexion :

```bash
ssh remora@remora.example.com
```

Mises à jour, Docker et Docker Compose (paquets Ubuntu) :

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker "$USER"
sudo reboot
```

Après reconnexion, vérifications :

```bash
docker run --rm hello-world
sudo sshd -T | grep -E 'passwordauthentication|permitrootlogin'
systemctl is-active unattended-upgrades
```

Résultats attendus : « Hello from Docker! », `passwordauthentication no`, `permitrootlogin` différent de `yes`, et `active`.

**Swap** : avec 1 Go de RAM, la construction de l'image (`npm ci`) peut épuiser la mémoire et sembler bloquée. Ajouter 2 Go de swap, une seule fois :

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

`free -m` doit ensuite afficher environ 2047 Mo sur la ligne « Swap ».

> `ufw` n'est pas utilisé : Docker écrit ses propres règles réseau et contourne celles de `ufw`. Le filtrage est assuré par le pare-feu de l'hébergeur (NSG sur Azure).

## 5. Installer Remora

Récupérer le code (dépôt public, aucune connexion à GitHub nécessaire) :

```bash
git clone https://github.com/TheoHVL/Remora.git
cd Remora/deploy
cp .env.example .env
```

Générer le secret TURN et noter l'IP privée de la VM :

```bash
openssl rand -hex 32
hostname -I
```

Remplir `.env` (`nano .env`) :

| Variable          | Valeur                                                               |
| ----------------- | -------------------------------------------------------------------- |
| `REMORA_DOMAIN`   | Le nom de domaine, sans `https://` (ex : `remora.example.com`)       |
| `TURN_SECRET`     | Le résultat de `openssl rand -hex 32`                                |
| `TURN_PUBLIC_IP`  | L'IP publique de la VM (page de la VM sur le portail de l'hébergeur) |
| `TURN_PRIVATE_IP` | La première adresse affichée par `hostname -I` (ex : `172.16.0.4`)   |

> `.env` contient le secret TURN : il est ignoré par Git et ne doit jamais être publié ni copié ailleurs que sur le serveur.

Lancer les trois services (la première fois, la construction de l'image prend quelques minutes) :

```bash
docker compose up -d --build
```

## 6. Vérifier

```bash
docker compose ps
```

Les trois services doivent être `running`. Ensuite :

- **Certificat** : `docker compose logs caddy` doit contenir `certificate obtained successfully`.
- **Signalisation** : dans l'appli, **Réglages → Serveur** → `wss://remora.example.com`. Le statut passe à « En ligne » et un ID s'affiche.
- **coturn** : `docker compose logs coturn` ne doit pas contenir d'erreur au démarrage.
- **Comptes** : `docker compose logs server` affiche `Technician accounts: N`. À 0, créer un premier compte (section suivante).
- **Identifiants TURN** : `docker compose logs server` doit afficher `STUN/TURN: <domaine>`. Le message `not configured` signifie que le serveur ne transmet aucun serveur STUN/TURN aux applis.
- **Chemin de la vidéo** : pendant une session, le bouton de diagnostic de la barre d'outils du technicien affiche `direct` (connexion d'un PC à l'autre) ou `relay` (vidéo relayée par coturn).

## 7. Comptes techniciens

Seuls les techniciens qui ont un compte pourront prendre le contrôle d'un poste. Il n'y a pas d'inscription libre : les comptes sont créés sur le serveur, depuis le dossier `deploy`.

**Créer un compte** (le mot de passe est demandé deux fois et ne s'affiche pas, 12 caractères minimum) :

```bash
docker compose exec server node apps/server/dist/cli.js create-user alice "Alice Martin"
```

- `alice` : identifiant de connexion (3 à 32 lettres, chiffres, `.`, `-` ou `_`).
- `"Alice Martin"` : nom affiché à la personne aidée. Il vient du compte, le technicien ne peut pas le modifier.

**Lister les comptes** :

```bash
docker compose exec server node apps/server/dist/cli.js list-users
```

**Supprimer un compte** (le technicien est déconnecté partout immédiatement) :

```bash
docker compose exec server node apps/server/dist/cli.js delete-user alice
```

**Journal des sessions** (qui a pris le contrôle de quel poste, quand et combien de temps ; les 20 dernières par défaut, heures en UTC) :

```bash
docker compose exec server node apps/server/dist/cli.js list-sessions 50
```

Le journal sert à **tracer les interventions**, pas à mesurer le travail des techniciens. Chaque technicien voit ses propres sessions dans l'appli (et peut leur donner un nom) ; il ne voit jamais celles des autres.

**Durée de conservation** : les sessions de plus de **365 jours**, et les ID permanents des postes qui ne se sont pas connectés depuis aussi longtemps, sont supprimés automatiquement, au démarrage du serveur puis une fois par jour. Pour choisir une autre durée, ajouter dans `.env` par exemple `SESSION_LOG_RETENTION_DAYS=180`, puis `docker compose up -d`. Voir [donnees-personnelles.md](donnees-personnelles.md).

Les comptes et le journal sont stockés dans une base SQLite, dans le volume Docker `server_data` : ils sont conservés lors des mises à jour et des redémarrages. `docker compose down -v` supprimerait ce volume, et donc tous les comptes et le journal.

## 8. Mettre à jour

```bash
cd ~/Remora
git pull
cd deploy
docker compose up -d --build
```

Seuls les services modifiés sont redémarrés. Les sessions en cours sont coupées pendant quelques secondes, puis les applis se reconnectent automatiquement.

## 9. Commandes utiles

| Commande                        | Effet                                                |
| ------------------------------- | ---------------------------------------------------- |
| `docker compose ps`             | État des services                                    |
| `docker compose logs -f server` | Journal en direct d'un service (Ctrl+C pour quitter) |
| `docker compose restart coturn` | Redémarre un service                                 |
| `docker compose down`           | Arrête tout (les certificats sont conservés)         |
| `docker image prune -f`         | Supprime les anciennes images après une mise à jour  |

Les services redémarrent seuls après un plantage ou un redémarrage de la VM (`restart: unless-stopped`). Les journaux sont limités à 3 × 10 Mo par service.

## 10. Sécurité

- **SSH** : par clé uniquement, connexion par mot de passe désactivée.
- **Ports** : seuls 22, 80, 443, 3478 et la plage de relais sont ouverts. Le serveur de signalisation n'est pas exposé directement.
- **Conteneur `server`** : utilisateur non-root, système de fichiers en lecture seule, aucun privilège Linux.
- **coturn** : quotas de connexions, relais interdit vers les réseaux privés et locaux (empêche d'atteindre le réseau interne de la VM).
- **Comptes techniciens** : mots de passe hachés avec argon2id (jamais stockés en clair). Après connexion, l'appli reçoit un jeton valable 7 jours ; seule son empreinte SHA-256 est stockée. Après 10 échecs en 5 minutes, le compte est bloqué pendant 5 minutes, et un même poste ne peut pas faire plus de 5 tentatives par minute.
- **Identifiants TURN temporaires** : aucun mot de passe fixe n'existe. Pour chaque session, le serveur de signalisation calcule un identifiant qui expire au bout de 12 heures (nom = date d'expiration, mot de passe = HMAC-SHA1 du nom avec le secret partagé), que coturn vérifie avec le même secret. Ces identifiants ne sont envoyés qu'aux deux applis d'une session en cours de mise en relation, et le secret ne quitte jamais le serveur.
- **Mises à jour** : correctifs de sécurité d'Ubuntu installés automatiquement. Les images Docker sont mises à jour à chaque `docker compose up -d --build` après un changement de version dans `docker-compose.yml`.

## 11. Dépannage

| Symptôme                                          | Cause probable et solution                                                                                       |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Caddy n'obtient pas de certificat                 | Port 80 ou 443 fermé dans le pare-feu, ou le domaine ne pointe pas vers l'IP de la VM (`getent hosts <domaine>`) |
| L'appli reste « Hors ligne »                      | Adresse saisie sans `wss://`, ou service `caddy`/`server` arrêté (`docker compose ps`)                           |
| La session se connecte mais la vidéo ne vient pas | Ports 3478 ou 49160-49200 fermés, ou `TURN_PUBLIC_IP` / `TURN_PRIVATE_IP` incorrects dans `.env`                 |
| `permission denied` avec `docker`                 | Utilisateur pas encore dans le groupe `docker` : se déconnecter puis se reconnecter                              |
| `set TURN_SECRET in .env`                         | Le fichier `.env` est absent ou incomplet dans `deploy/`                                                         |
