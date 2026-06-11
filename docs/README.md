# Page de garde — Projet de Fin d'Études

Page de garde (cover page) en français pour le rapport de PFE.

## Fichiers

- `page-de-garde.html` — la page de garde modifiable (format A4, prête à imprimer).
- `page-de-garde.pdf` — version PDF générée à partir du HTML.

## Contenu

- **Filière :** Génie Informatique
- **Projet :** Application web pour la gestion des PFEs (Django)
- **Réalisé par :** Mohamed Amine Asselgui & Saad Elhor
- **Encadré par :** R. Ait Daoud
- **Date de soutenance :** 15 juin 2026

## Ajouter votre logo

1. Placez votre fichier de logo dans le dossier `docs/` sous le nom **`logo.png`**.
2. Rouvrez `page-de-garde.html` : le logo remplacera automatiquement le cadre en pointillés.

> Si aucun fichier `logo.png` n'est présent, un cadre « Insérez ici votre logo » s'affiche à la place.

## Regénérer le PDF

Avec Google Chrome installé :

```bash
google-chrome --headless --no-pdf-header-footer \
  --print-to-pdf=page-de-garde.pdf page-de-garde.html
```

Ou simplement : ouvrez `page-de-garde.html` dans un navigateur, puis **Imprimer → Enregistrer au format PDF** (taille A4, marges « Aucune »).
