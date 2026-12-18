# Données personnelles

Ce document liste les données personnelles que Remora traite, pourquoi, et combien de temps elles sont gardées. Il sert de base au **registre des traitements** (RGPD, art. 30) et à l'**information des personnes** (art. 13) de l'entreprise qui utilise Remora.

> Remora est un logiciel. Le **responsable du traitement** est l'organisation qui installe le serveur et l'utilise pour aider des personnes (par exemple une entreprise de maintenance informatique). C'est à elle de tenir son registre, d'informer ses techniciens et ses clients, et de répondre à leurs demandes. Pour un client professionnel, elle peut aussi agir comme **sous-traitant** (art. 28) : un contrat le précise.

## 1. Principe : rien n'est enregistré pendant une session

L'image de l'écran, le son, le presse-papiers et les actions de la souris et du clavier passent **directement d'un ordinateur à l'autre**, chiffrés de bout en bout (WebRTC : DTLS-SRTP). Quand une connexion directe est impossible, ils passent par le relais TURN, qui les transmet **sans pouvoir les lire**. Ils ne sont **jamais enregistrés**, ni sur les ordinateurs ni sur le serveur.

Les **fichiers** échangés pendant une session (du technicien vers la personne aidée, ou l'inverse) suivent le même chemin direct et chiffré : ils ne passent jamais par le serveur. Chaque fichier n'est écrit sur l'ordinateur qui le reçoit (dans son dossier Téléchargements) qu'après l'**accord** de son utilisateur, qui peut aussi arrêter la réception. La liste « Fichiers » de l'application n'est gardée qu'en mémoire : elle disparaît à la fermeture de l'application.

Remora n'a **ni cookie, ni traceur, ni statistique d'utilisation**. Les polices sont incluses dans l'application : rien n'est téléchargé chez un tiers au lancement.

## 2. Données traitées

| Donnée                                                                                                         | Où                                        | Pourquoi                                                               | Base légale (art. 6)                                               | Durée                                                                                 |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Compte technicien : identifiant, nom affiché, empreinte du mot de passe (argon2id)                             | Serveur                                   | Vérifier qui prend la main, afficher son nom à la personne aidée       | Contrat de travail / intérêt légitime (sécurité des interventions) | Jusqu'à la suppression du compte                                                      |
| Jetons de connexion (seule leur empreinte SHA-256 est stockée)                                                 | Serveur                                   | Rester connecté sans retaper le mot de passe                           | Idem                                                               | 7 jours, supprimés à la déconnexion                                                   |
| Journal des sessions : technicien, ID du poste, nom de l'ordinateur, nom donné par le technicien, début et fin | Serveur                                   | Tracer les interventions (qui a pris la main sur quel poste, quand)    | Intérêt légitime (traçabilité, sécurité)                           | **365 jours** par défaut (`SESSION_LOG_RETENTION_DAYS`), puis suppression automatique |
| Historique du poste aidé : nom du technicien, début et fin                                                     | Poste aidé uniquement                     | Permettre à la personne aidée de savoir qui s'est connecté à son poste | Intérêt légitime (transparence)                                    | 50 sessions et **365 jours** au plus ; bouton « Effacer l'historique de ce poste »    |
| ID permanent du poste, empreinte SHA-256 de sa clé secrète, date de dernière connexion                         | Serveur                                   | Garder le même ID d'un lancement à l'autre                             | Intérêt légitime (fonctionnement du service)                       | Oublié après **365 jours** sans connexion (`SESSION_LOG_RETENTION_DAYS`)              |
| Clé secrète du poste (chiffrée par le système)                                                                 | Poste uniquement                          | Prouver au serveur que le poste possède son ID                         | Intérêt légitime (fonctionnement du service)                       | Tant que l'appli est installée                                                        |
| Adresses IP                                                                                                    | Serveur (en mémoire), journaux techniques | Mettre les deux ordinateurs en relation                                | Intérêt légitime (fonctionnement du service)                       | Journaux limités à 3 × 10 Mo par service (quelques jours), puis écrasés               |

Le **nom de l'ordinateur** (par exemple `PC-ACCUEIL`) peut contenir le nom d'une personne (`PC-de-Marie`) : c'est alors une donnée personnelle. Il n'est envoyé au technicien **qu'après l'accord** de la personne aidée, et la fenêtre d'accord le dit. Le nom qu'un technicien donne à une session (« Mme Dupont - imprimante ») est aussi une donnée personnelle : il suit la même durée que le journal.

Aucune **donnée sensible** (art. 9 : santé, opinions…) n'est collectée par Remora. Elle peut toutefois **apparaître à l'écran** pendant une session : c'est pour cela que rien n'est enregistré, que la personne aidée accepte chaque session et peut la couper à tout moment (Ctrl+Alt+Q).

## 3. Information et consentement

- **Personne aidée** : avant chaque session, la fenêtre d'accord affiche le nom vérifié du technicien, ce qu'il pourra faire, que rien n'est enregistré et que le nom de l'ordinateur lui est transmis. Rien ne démarre sans « Accepter ». Pendant la session, un bandeau reste affiché.
- **Techniciens** : l'entreprise les informe **avant** la mise en service que leurs sessions sont journalisées, dans quel but (traçabilité, pas contrôle de productivité : Code du travail, art. L1121-1 et L1222-4) et pour combien de temps. Selon sa taille, elle consulte aussi le CSE.

## 4. Droits des personnes

- **Technicien** : il voit ses sessions dans l'appli. L'administrateur peut supprimer son compte (`delete-user`) ; ses sessions restent dans le journal jusqu'à la fin de la durée de conservation, sans lien avec le compte supprimé.
- **Personne aidée** : elle voit l'historique de son poste et peut l'effacer. Pour le journal du serveur, la demande se fait auprès de l'entreprise, qui peut le consulter avec `list-sessions`.

## 5. Sécurité (art. 32)

Mots de passe hachés (argon2id), jetons hachés, HTTPS et `wss://` (Caddy), identifiants TURN temporaires, conteneurs sans privilèges, relais interdit vers les réseaux privés. Détails dans [deploiement.md](deploiement.md#10-sécurité).

## 6. Points à vérifier par l'entreprise

- Héberger le serveur **dans l'Union européenne** (choisir la région de la VM en conséquence).
- Ajouter le traitement à son **registre** et informer ses techniciens.
- En cas de violation de données (vol de la base, par exemple), la **notifier à la CNIL sous 72 heures** (art. 33).
- Toute fonction future qui enregistrerait des sessions (vidéo) demandera une nouvelle analyse, probablement une **AIPD** (art. 35).

> Ce document décrit le fonctionnement de Remora ; il ne remplace pas l'avis du délégué à la protection des données (DPO) de l'entreprise.
