# Atelier Polvé

Boutique de démonstration sous Node 24, Express, SQLite et Stripe Checkout. Voir [le comparatif](PAIEMENTS.md).

## Essai

Avec Node 24, lancer `npm ci`, `npm test`, puis `npm start`. Ouvrir http://localhost:3000. Sans clés Stripe, les commandes sont simulées. Utiliser uniquement des données fictives. Pour Docker local, lancer `docker compose build` puis `docker compose run --rm -p 127.0.0.1:3000:3000 boutique`.

## Collection

L’accueil permet de choisir entre la polaire (`/polaire`, 149 €) et la capuche (`/capuche`, 79 €). Les deux modèles partagent les douze tissus. La capuche se décline en version Ville sans casque ou XL avec casque. La capuche extérieure, le cache-nez et le tour de cou ont chacun leur coloris.

La page `/ensemble` permet de composer les deux pièces en vue portée ou côte à côte. Les liens entre les configurateurs conservent les coloris et les tailles. Chaque pièce garde ses zones indépendantes. Les raccourcis du nuancier permettent de reprendre une couleur de l’autre pièce. L’ajout au panier crée deux articles distincts, retirables séparément.

Le catalogue partagé dans `static/product.mjs` définit les prix, les zones et les tailles ou versions. Les articles antérieurs au champ `product` restent des polaires. Le serveur calcule le prix de chaque article et le total des paniers mixtes.

La géométrie de la capuche se trouve dans `static/hood.js`. Comme pour la polaire, la vue de face utilise une image de référence de 1 254 × 1 254 pixels (`static/capuche.png`). Le module `static/render.js` repère les trois zones et les accessoires, puis applique le nuancier commun. Le modèle 3D reprend le relief de cette image sur ses panneaux avant et la texture de la polaire sur les côtés et au dos. Si l’image change, ajuster les contours et les cordons dans les deux modules.

## Administration

Le tableau de bord sur `/admin` utilise React, Ant Design et Recharts. Le code source se trouve dans `admin.jsx`, `admin-data.mjs` et `admin.css`. La commande `npm start` compile ces fichiers avec esbuild au démarrage. Pour actualiser l’interface d’une instance locale déjà lancée, exécuter `npm run build` puis recharger la page. Une modification de `server.mjs` nécessite aussi un redémarrage du serveur. Docker effectue la compilation pendant la construction de l’image.

La commande Actualiser utilise le mot de passe conservé en mémoire dans l’onglet. Déconnexion ou le rechargement de la page efface cet accès.

**Vue d’ensemble et Audience** partagent une période de 7, 30 ou 90 jours, aujourd’hui inclus en heure de Paris. La période initiale est de 30 jours. Les commandes sont rattachées à leur date de création. Le graphique indique zéro les jours sans activité mesurée.

**Exclure les visites admin** est activé à chaque connexion. Désactiver ce filtre pour réintégrer les visites dans les rapports. La page Audience indique combien de vues admin sont concernées. Les commandes restent visibles dans les deux cas.

Après une connexion réussie, les événements déjà enregistrés sous l’identifiant de mesure du navigateur sont classés comme visites admin. Un cookie `adminVisit` commun aux administrateurs, valable 90 jours et limité à `/event`, permet de reconnaître les visites suivantes, même après déconnexion. Il ne donne aucun droit d’accès et ne modifie pas le consentement. Les identifiants classés restent exclus par défaut tant que des événements associés sont conservés. Se connecter une fois depuis chaque navigateur utilisé pour administrer la boutique. Sur un navigateur partagé, les visites des autres utilisateurs du même profil peuvent aussi être exclues.

**Commandes** affiche tout l’historique disponible à la première ouverture depuis le menu. Les raccourcis du tableau de bord reprennent la période et l’état choisis. La recherche et les filtres sélectionnent des commandes entières. L’export CSV contient toutes leurs pièces, même sur les autres pages, avec une ligne par pièce, le nom et l’e-mail du client. Conserver ce fichier en lieu sûr. La fiche atelier imprimable depuis une commande omet les coordonnées du client.

## Déploiement Coolify

1. Dans le dossier extrait, si GitHub CLI est connecté avec les droits de création, exécuter `gh repo create atelier-polve --private --source=. --remote=origin --push`. Si le dossier .git a été omis à l’extraction, utiliser d’abord `git init -b main && git add . && git commit -m "Atelier Polvé"`.
2. Créer une ressource Docker Compose à partir du dépôt, branche main, fichier /compose.yaml. Associer au service boutique un domaine HTTPS avec le port interne 3000 dans Coolify. Garder une seule instance et un seul proxy de confiance. Aucun port hôte requis.
3. Définir PUBLIC_URL avec l’origine HTTPS sans barre finale et ADMIN_PASSWORD avec un secret aléatoire unique de 32 caractères ou plus. Sans secret de 12 caractères minimum, les statistiques et les commandes restent verrouillées sur /admin. Limiter aussi cette route et /stats par accès privé au niveau du proxy.
4. Déployer, vérifier le contrôle de santé sur /me puis une simulation invité et une avec compte. Conserver le volume atelier monté sur /data. Sauvegarder régulièrement atelier.db avec l’API de sauvegarde SQLite ou le volume complet service arrêté. Vérifier la restauration avant mise en vente.
5. Pour tester Stripe, enregistrer https://votre-domaine/webhook pour checkout.session.completed, définir STRIPE_SECRET_KEY avec la clé de test et STRIPE_WEBHOOK_SECRET avec le secret de cet endpoint. Redéployer. Tester succès, refus et annulation. Seul un webhook signé avec montant, devise et référence conformes marque la commande payée. Vérifier dans /admin la composition et l’adresse. Séparer bases et secrets de test et de production. Utiliser les secrets de production uniquement après validation. Aucun secret dans Git.

## Avant la vente

Valider avec l’atelier le prix de 149 € TTC supposé, la livraison France incluse, le barème XS–XXL, les teintes et la disponibilité. Le visuel généré à partir des références est indicatif, vérifier les échantillons physiques. Les manches sont assorties. Modifier static/product.mjs, static/index.html et le guide dans static/app.js pour adapter le catalogue. Le prix faisant foi est celui du serveur.

Renseigner les mentions légales, CGV, médiation, délais, conditions de retour des pièces personnalisées, composition textile et politique de confidentialité. Faire valider fiscalité, gestion des consentements et durées de conservation. Configurer les reçus Stripe et la confirmation de commande. Prévoir vérification e-mail, récupération du mot de passe, suppression des comptes et gestion des remboursements avant ouverture publique. Aucune relance ni gestion automatique de stock ou d’expédition.

Les statistiques facultatives comptent les navigateurs ayant accepté via le panneau sous le bouton d’achat ou le menu. Un identifiant local aléatoire distingue les visiteurs. Les vues incluent les fenêtres, le temps compte la visibilité de l’onglet, les clics concernent les contrôles instrumentés. Les événements sont purgés après environ 90 jours et les simulations ou commandes en attente après 30 jours. Les sessions expirent après sept jours. Le modèle unique empêche encore un classement entre produits. Les paiements et commandes restent enregistrés indépendamment du consentement.
