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

| Rôle                      | Couleur   | Usage                                        |
| ------------------------- | --------- | -------------------------------------------- |
| Principale                | `#2563EB` | Bleu océan : boutons principaux, liens, logo |
| Secondaire                | `#14B8A6` | Vert d'eau : accents, dégradé du logo        |
| Fond sombre               | `#0B1220` | Bleu abysse                                  |
| État « connecté »         | `#22C55E` | Badge de statut uniquement                   |
| État « en attente »       | `#F59E0B` | Bandeau pendant le choix de l'écran          |
| État « partage / danger » | `#EF4444` | Bandeau de partage, fin de session           |

Les couleurs d'état ont un **sens** (vert = tout va bien, orange = en attente, rouge = attention) : elles ne servent jamais à la décoration. C'est pour cela que la couleur secondaire est un vert d'eau, et non un vert franc.

## Typographie

- Textes : la police du système (`system-ui`), lisible et familière sur chaque OS.
- ID et mots de passe : une police à chasse fixe (`ui-monospace`), où chaque chiffre est facile à distinguer.

## Ton des textes

- Vouvoiement, phrases courtes, mots simples : beaucoup d'utilisateurs ne sont pas techniciens.
- Toujours dire **ce qui se passe** et **quoi faire** (« Choisissez l'écran à partager dans la fenêtre du système… »).
- Aucun texte écrit en dur dans l'interface : tout passe par les traductions (`i18n.ts`), en français et en anglais.
