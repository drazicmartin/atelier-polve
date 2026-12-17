# Paiements pour Atelier Polvé

Hypothèse de calcul en France, 149 € encaissés en euros par commande, tarification publique sans abonnement ni négociation. Montants arrondis par opération. Les contrats, remboursements, litiges, cartes commerciales, devises et éventuelles options peuvent changer le coût.

| Offre et réseau | Frais par paiement | À 149 € | 100 paiements |
|---|---:|---:|---:|
| [Stripe Checkout](https://stripe.com/fr/pricing), carte standard EEE | 1,50 % + 0,25 € | 2,49 € | 249 € |
| [Mollie](https://www.mollie.com/fr/pricing), réseau CB consommateur | 1,20 % + 0,25 € | 2,04 € | 204 € |
| Mollie, Visa ou Mastercard consommateur EEE | 1,80 % + 0,25 € | 2,93 € | 293 € |
| [SumUp](https://www.sumup.com/fr-fr/tarifs/), en ligne à l’utilisation | 2,50 % | 3,73 € | 373 € |

## Choix

Je recommande Stripe Checkout pour le lancement. Le travail de développement est déjà réalisé pour les cartes et la collecte d’adresse. Il reste à ouvrir et valider le compte marchand, renseigner les secrets, tester les retours, vérifier les virements et organiser les remboursements. Aucune saisie de carte sur le serveur de l’atelier. Le coût mensuel hors ventes est nul pour cette intégration standard, hors hébergement et maintenance.

Mollie peut coûter le moins cher. Avec uniquement les deux catégories du tableau, le seuil théorique avant arrondi est de 50 % de paiements réellement traités sur CB. À 80 % CB, 100 ventes reviennent à environ 222 €, soit 27 € économisés. Une carte française peut être routée via Visa ou Mastercard. Vérifier la répartition sur les relevés avant de changer. Un passage à Mollie demanderait de remplacer la création de session, de relire le paiement côté serveur à réception de la notification et de tester la récupération des adresses. Pour 300 € de travail supplémentaire à titre d’exemple, le gain à 80 % CB amortirait le changement après environ 1 120 commandes.

SumUp est intéressant si l’atelier utilise déjà sa caisse ou pour de petits montants. Avec les taux comparés ici, les deux tarifs Stripe et SumUp se rejoignent à 25 €. À 149 €, l’absence de frais fixes ne compense plus le pourcentage. Prévoir une nouvelle intégration de paiement, la collecte d’adresse et le contrôle du statut.

Les estimations supposent une seule pièce par règlement. Vérifier les grilles liées et le contrat du marchand avant activation.
