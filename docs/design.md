# Guide de style

Identité visuelle de Remora : à suivre pour toute nouvelle interface, page ou communication.

## Le logo

Un rémora effilé, tranché par des « lames » qui évoquent la vitesse, avec sa **ventouse** sur la tête : le trait qui le distingue d'un autre poisson (c'est par elle qu'il s'accroche, comme l'application s'accroche à un poste distant).

| Fichier                           | Usage                                                    |
| --------------------------------- | -------------------------------------------------------- |
| `apps/desktop/resources/logo.svg` | Logo horizontal : en-tête de l'application, README, docs |
| `apps/desktop/resources/icon.svg` | Icône de l'application (source vectorielle)              |
| `apps/desktop/resources/icon.png` | Icône exportée en 512 × 512 (fenêtre, barre des tâches)  |
| `apps/desktop/resources/icon.ico` | Icône Windows : une image par taille (16 à 256 px)       |

Règles :

- Le rémora **regarde vers la droite** (élan, progression). Ne pas le retourner.
- Le logo garde son dégradé, **bleu à la tête, vert d'eau à la queue**. Sur un fond coloré, utiliser la version blanche (comme dans l'icône).
- Ne pas déformer, recolorer, ajouter d'ombre ou de contour.
- Taille minimale du logo horizontal : **24 px de haut**. En dessous, utiliser l'icône.

L'icône est un carré arrondi en dégradé avec le rémora blanc, incliné vers le haut à droite. Une icône ne se contente pas de réduire le logo : chaque petite taille est simplifiée. Dans `icon.ico`, à 48 px les entailles de la ventouse disparaissent, et de 32 à 16 px seule la silhouette reste, épaissie pour rester lisible.

Pour réexporter le PNG après une modification du SVG, avec Inkscape par exemple :

```bash
inkscape apps/desktop/resources/icon.svg -w 512 -h 512 -o apps/desktop/resources/icon.png
```

> Origine : silhouette obtenue avec un générateur d'images par IA, puis vectorisée (potrace) et retouchée.

## Couleurs

| Rôle                      | Clair     | Sombre    | Usage                                               |
| ------------------------- | --------- | --------- | --------------------------------------------------- |
| Bleu (technicien)         | `#2457E6` | `#5A86FF` | Côté technicien : boutons principaux, liens, titres |
| Vert d'eau (ce poste)     | `#0B8F84` | `#0E7F76` | Bloc « ce poste », bouton « Accepter », accents     |
| Fond                      | `#F2F6F8` | `#081219` | Fond de la fenêtre (le sombre est un bleu abysse)   |
| État « connecté »         | `#15803D` | `#4ADE80` | Badge de statut uniquement                          |
| État « en attente »       | `#B45309` | `#F59E0B` | Bandeau pendant le choix de l'écran                 |
| État « partage / danger » | `#C62828` | `#EF4444` | Bandeau de partage, fin de session                  |

Les deux couleurs principales ont un **sens** : le vert d'eau désigne toujours _ce poste_ (la personne aidée), le bleu toujours _le technicien_. Les couleurs d'état (vert = tout va bien, orange = en attente, rouge = attention) ne servent jamais à la décoration. C'est pour cela que la couleur du poste est un vert d'eau, et non un vert franc.

Toutes les couleurs sont des variables CSS (`--teal`, `--blue`…) définies une fois en haut de `style.css`, avec une version pour chaque thème. Le texte garde un contraste d'au moins 4,5:1 avec son fond.

## Typographie

| Usage                               | Police                   | Pourquoi                                                   |
| ----------------------------------- | ------------------------ | ---------------------------------------------------------- |
| Titres, boutons, ID et mot de passe | **Unbounded** (variable) | Large et géométrique : donne son caractère à l'application |
| Textes                              | **Onest** (variable)     | Sobre et très lisible en petite taille, accents complets   |

Les deux polices sont sous licence libre (SIL Open Font License) et **incluses dans l'application** (paquets `@fontsource-variable/*`) : rien n'est téléchargé au lancement, et l'affichage est le même sous Windows et Linux. Les chiffres de l'ID ont tous la même largeur (`tabular-nums`) pour être faciles à dicter.

Les tailles de texte sont en `rem` : sur un grand écran, toute l'interface grandit d'un coup (18 px puis 20 px au lieu de 16 px).

## L'accueil : « le rémora et le requin »

L'accueil illustre le nom de l'application :

- le **grand bloc vert d'eau** est le requin : _ce poste_, avec son ID et son mot de passe ;
- le **module blanc** est le rémora : la partie technicien, qui « s'accroche » au bloc le long de sa coupe en diagonale ;
- le **logo**, posé au milieu de la coupe, joue le rôle de la ventouse.

Les deux coins libres accueillent ce qui sert **aux deux côtés** : l'activité récente en haut à droite, les fichiers échangés en bas à gauche. Ils restent en dehors des deux blocs pour ne pas sembler appartenir à l'un d'eux. Dans le module, les champs sont l'un sous l'autre : le formulaire occupe la hauteur libre sous la coupe. La coupe est calculée par le code (`home-shape.ts`) pour ne jamais toucher un texte : elle descend si l'ID est long, et s'arrête avant le formulaire. Dans une petite fenêtre, la coupe disparaît et les deux parties deviennent deux cartes côte à côte.

Les raccourcis clavier sont réunis dans un petit menu (bouton clavier en haut à droite, ou touche F1). Chaque touche y est dessinée comme une vraie touche, avec un bord inférieur plus épais.

La fenêtre d'accord reprend la même idée : le logo est posé sur son bord, le nom du technicien est en bleu et la liste dit exactement ce qu'il pourra faire.

> Méthode : la refonte s'appuie sur des règles publiques, lues avant de dessiner : le guide `frontend-design` d'Anthropic (une idée forte plutôt qu'un style générique), l'échelle de tailles d'Open Props et le guide de code HTML/CSS de Mark Otto.

## Ton des textes

- Vouvoiement, phrases courtes, mots simples : beaucoup d'utilisateurs ne sont pas techniciens.
- Toujours dire **ce qui se passe** et **quoi faire** (« Choisissez l'écran à partager dans la fenêtre du système… »).
- Aucun texte écrit en dur dans l'interface : tout passe par les traductions (`i18n.ts`), en français et en anglais.
