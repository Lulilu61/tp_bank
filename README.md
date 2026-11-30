# The Owl Bank

Mini-application bancaire réalisée pour le TP TypeScript (M1, Sup de Vinci) : des **utilisateurs**, leurs **comptes bancaires**, et les **opérations** sur ces comptes, de la base de données jusqu'à l'écran.

L'interface reprend l'esprit de l'univers des Boiling Isles : la banque s'appelle **The Owl Bank (Bonesborough Branch)** et la monnaie est le **Snail**. Toutes les données sont fictives (adresses en `.example`, IBAN générés).

## Stack

| Couche | Choix | Justification |
|---|---|---|
| Back-end | **Express 5** + TypeScript (strict), exécuté directement par Node 26 | Référence du cours ; Express 5 transmet automatiquement les erreurs des routes `async` au gestionnaire d'erreurs. |
| Base de données | **MongoDB** + **Mongoose** | Référence du cours ; la relation utilisateur → comptes est une référence `userId`, et les contraintes d'intégrité sont vérifiées dans le code métier (ce qu'il aurait fallu faire aussi avec une clé étrangère pour renvoyer les bons codes HTTP). |
| Front web | **Angular 22** (composants standalone, signaux, formulaires réactifs) + SCSS | Référence du cours ; TypeScript strict et `strictTemplates` vérifient aussi les templates HTML. |
| Authentification | **JWT** (`jsonwebtoken`) + **bcryptjs** | Jeton signé HS256, durée 1 h ; mots de passe hachés avec bcrypt (coût 12), bibliothèque sans compilation native. |
| Documentation | **OpenAPI 3** + `swagger-ui-express` | Fichier `openapi.json` versionné, interface interactive sur `/api/docs`. |
| Recette | **Postman** | Collection organisée par dossiers, avec un test automatique par requête. |

## Lancer le projet

### Prérequis

- Node 26 et npm
- MongoDB en local, **configuré en replica set** (nécessaire aux transactions, voir plus bas)
- Angular CLI 22 (`npm install -g @angular/cli`)

### MongoDB en replica set

Les dépôts, retraits et virements utilisent des **transactions MongoDB**, qui exigent un replica set (même à un seul nœud). Sur une installation locale :

1. Ajouter dans `mongod.cfg` :
   ```yaml
   replication:
     replSetName: rs0
   ```
2. Redémarrer le service MongoDB, puis exécuter une seule fois dans `mongosh` : `rs.initiate()`.
3. Vérifier avec `rs.status()` que le nœud est `PRIMARY`.

### Back-end

```bash
cd back
npm install
cp .env.example .env    # puis renseigner JWT_SECRET
npm run dev             # http://localhost:3000
npm run typecheck       # vérification des types
```

Variables d'environnement (`.env`) :

| Variable | Exemple | Rôle |
|---|---|---|
| `PORT` | `3000` | port de l'API |
| `MONGO_URI` | `mongodb://localhost:27017/owl_bank?replicaSet=rs0` | base `owl_bank`, replica set `rs0` |
| `JWT_SECRET` | chaîne aléatoire longue | secret de signature des jetons ; le serveur refuse de démarrer s'il est absent |
| `JWT_EXPIRES_IN_SECONDS` | `3600` | durée de validité du jeton |

Générer un secret : `node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"`.

### Front-end

```bash
cd front
npm install
ng serve                # http://localhost:4200
ng build                # vérification complète (types + templates)
```

L'adresse de l'API est définie dans `src/environments/`.

## Structure du dépôt

```
tp_bank/
├── back/
│   ├── openapi.json          description OpenAPI de l'API
│   └── src/
│       ├── app.ts            assemblage de l'application (middlewares, routes)
│       ├── server.ts         connexion MongoDB et démarrage
│       ├── config/           lecture et vérification des variables d'environnement
│       ├── models/           schémas Mongoose : User, BankAccount, Transaction
│       ├── validation/       vérification des données reçues (corps, filtres, IBAN)
│       ├── routes/           auth, users, accounts
│       ├── services/         opérations bancaires (transactions MongoDB)
│       ├── middlewares/      authentification, propriété, ids, 404, erreurs
│       ├── auth/             hachage des mots de passe, création et vérification des JWT
│       ├── errors/           HttpError
│       └── types/            augmentation du type Request d'Express
├── front/
│   └── src/
│       ├── styles/           thème global (design tokens, boutons, formulaires, alertes)
│       └── app/
│           ├── core/         modèles, services d'API, store d'authentification, intercepteur, guards
│           ├── shared/       pipes d'affichage (Snails, IBAN), libellés
│           ├── layout/       header
│           └── pages/        home, login, register, dashboard, account-detail, profile, not-found
└── postman/                  collection Postman (format Native Git, voir plus bas)
```

## Modèles de données

L'identifiant de chaque document est le champ **`_id`**, un ObjectId généré par MongoDB (24 caractères hexadécimaux). Un identifiant mal formé renvoie 400.

**User** : `firstName`, `lastName`, `email` (unique, stocké en minuscules), `passwordHash` (jamais renvoyé par l'API), `createdAt`, `updatedAt`.

**BankAccount** : `userId` (référence à User, non modifiable), `iban` (unique, non modifiable), `type` (`checking` ou `savings`), `label` (optionnel), `balanceCents`, `createdAt`, `updatedAt`.

**Transaction** (registre) : `accountId`, `type` (`deposit`, `withdrawal`, `transfer_out`, `transfer_in`), `amountCents`, `source` (pour un dépôt : `counter` ou `transfer`), `counterpartyAccountId` et `transferId` (pour un virement), `createdAt`. Une transaction n'est jamais modifiée ni supprimée.

### Pourquoi `balanceCents` est un entier

Le sujet laisse le type de `balanceCents` en `???` et parle de « décimal ». Les règles et la recette imposent pourtant un **entier positif ou nul** (`12.5` renvoie 400). Le type est donc `number`, validé avec `Number.isInteger`. Le solde est stocké en **centimes** pour éviter les erreurs des nombres à virgule (`0.1 + 0.2 !== 0.3`) : `10000` correspond à 100,00 Snails. La conversion pour l'affichage n'a lieu qu'à un seul endroit du front (le pipe `snails`).

## API

Toutes les routes `/api/users` et `/api/accounts` exigent l'en-tête `Authorization: Bearer <token>`. Seules `/api/health`, `/api/auth/*` et `/api/docs` sont publiques. Toutes les erreurs sont renvoyées en JSON : `{ "message": "..." }`.

| Méthode | URL | Rôle | Succès |
|---|---|---|---|
| GET | `/api/health` | état de l'API | 200 |
| POST | `/api/auth/register` | inscription (avec mot de passe) | 201 |
| POST | `/api/auth/login` | connexion, renvoie `{ token }` | 200 |
| GET | `/api/users` | l'utilisateur connecté (tableau d'un élément) | 200 |
| GET | `/api/users/:id` | lire son profil | 200 |
| POST | `/api/users` | créer un profil **sans mot de passe** | 201 |
| PATCH | `/api/users/:id` | modifier son profil | 200 |
| DELETE | `/api/users/:id` | supprimer son profil | 204 |
| GET | `/api/users/:id/accounts` | ses comptes | 200 |
| GET | `/api/accounts` | ses comptes (filtres `?userId=` et `?type=`) | 200 |
| GET | `/api/accounts/lookup?iban=` | nom du titulaire d'un IBAN, avant un virement | 200 |
| GET | `/api/accounts/:id` | lire un compte | 200 |
| POST | `/api/accounts` | ouvrir un compte | 201 |
| PATCH | `/api/accounts/:id` | modifier `label` et/ou `type` | 200 |
| DELETE | `/api/accounts/:id` | clôturer un compte | 204 |
| POST | `/api/accounts/:id/deposits` | dépôt | 201 |
| POST | `/api/accounts/:id/withdrawals` | retrait | 200 |
| POST | `/api/accounts/:id/transfers` | virement vers un IBAN | 200 |

La documentation complète (corps, paramètres, codes de réponse, règles métier) est disponible sur **http://localhost:3000/api/docs** (bouton *Authorize* pour coller le jeton), et le fichier brut sur `/api/docs/openapi.json`.

### Règles métier

1. E-mail et IBAN uniques → **409**.
2. Pas de compte pour un utilisateur inexistant → **400**.
3. `balanceCents` est un entier positif ou nul → **400** sinon.
4. Sur un compte, seuls `label` et `type` sont modifiables par `PATCH` → **400** pour tout autre champ.
5. Pas de suppression d'un utilisateur qui possède des comptes → **409**.
6. Pas de clôture d'un compte dont le solde n'est pas nul → **409**.

Règles ajoutées avec les opérations :

7. Montant d'une opération : entier de 1 à 1 000 000 centimes (10 000 Snails) → **400** sinon.
8. Découvert interdit : retrait ou virement supérieur au solde → **409**.
9. Virement : le compte source doit appartenir à l'utilisateur connecté (**403**) ; le compte cible est identifié par son IBAN et doit exister (**400**) ; virement vers le même compte interdit (**400**).
10. Cohérence du registre : le solde d'un compte est toujours égal à la somme de ses transactions.

### Codes HTTP

| Code | Quand |
|---|---|
| 400 | corps, champ, filtre, identifiant ou JSON invalide ; champ non modifiable ; donnée du corps qui désigne une ressource inexistante |
| 401 | jeton absent, invalide ou expiré ; identifiants de connexion incorrects (même message pour un e-mail inconnu et un mauvais mot de passe) |
| 403 | ressource appartenant à un autre utilisateur |
| 404 | ressource désignée par l'URL inexistante, route inconnue |
| 409 | doublon, solde insuffisant, suppression interdite par une règle métier |
| 500 | erreur inattendue (détail journalisé côté serveur, jamais renvoyé au client) |

## Choix de conception

### Authentification et règle de propriété

- Le mot de passe est haché avec bcrypt et le champ `passwordHash` est protégé deux fois (`select: false` et suppression dans `toJSON`).
- Le middleware `requireAuth` vérifie le jeton (algorithme HS256 uniquement) et ajoute l'utilisateur à la requête. Le type `Request` d'Express est complété par **fusion de déclarations** (`src/types/express-request.d.ts`), sans `any`.
- **Propriété** : un utilisateur ne voit et ne modifie que son profil et ses comptes. Pour `/api/users/:id`, l'id est comparé au jeton **avant** toute requête en base, pour ne pas révéler l'existence d'un identifiant.
- `POST /api/users` est conservée pour respecter le contrat : elle crée un profil sans mot de passe (comme un conseiller au guichet). L'inscription d'un client passe par `/api/auth/register`.

**Écarts de la recette dus au JWT** : les tests 5 et 14 (identifiant valide mais absent) renvoient **403** au lieu de 404, puisque cet identifiant n'est pas celui de l'utilisateur connecté. De même pour le test 21 (`userId` d'un autre) et le cas 404 du test 30. Les tests 15 et 16 se font sur l'utilisateur connecté, après clôture de ses comptes.

### Opérations et transactions MongoDB

- Chaque opération modifie le solde **et** écrit dans le registre. Les deux écritures sont regroupées dans une **transaction MongoDB** (`session.withTransaction`) : soit tout est enregistré, soit rien. Un virement débite, crédite et écrit deux lignes (`transfer_out` et `transfer_in`, liées par un même `transferId`) dans la même transaction.
- Le solde est modifié avec l'opérateur **`$inc`**, calculé par le serveur sur la valeur actuelle : deux dépôts simultanés ne peuvent pas s'écraser.
- Le retrait vérifie le solde et le modifie **en une seule opération atomique** (filtre `balanceCents: { $gte: montant }`), ce qui évite qu'un autre retrait passe entre la vérification et la modification.
- Un **solde d'ouverture** est enregistré comme un dépôt (source `counter`) dans la même transaction que la création du compte.
- Le champ `source` d'un dépôt est déclaré par le client. Dans une vraie banque, c'est l'établissement qui constate l'origine des fonds : c'est une simplification assumée.

### Vérification du bénéficiaire

Avant un virement, le front appelle `GET /api/accounts/lookup?iban=...`, qui renvoie seulement le **prénom et l'initiale du nom** du titulaire (par exemple `Amity B.`). L'utilisateur vérifie le nom, puis confirme. Si l'IBAN est modifié après la vérification, il faut revérifier.

**Limite connue** : un utilisateur connecté pourrait tester des IBAN pour découvrir des noms (énumération). La parade classique serait une limitation du nombre de requêtes (*rate limiting*), non mise en place ici.

### IBAN et dépôt d'ouverture

- L'API exige un IBAN à la création d'un compte. Le **front le génère** au format `BIkk OWLBANK…`, avec de vrais chiffres de contrôle (modulo 97, norme ISO 13616). En production, cette attribution reviendrait au serveur, seul garant de l'unicité.
- Le front impose un **dépôt d'ouverture d'au moins 50 Snails**. Le back accepte toujours un solde de 0 pour respecter le contrat du sujet (la recette crée un compte vide pour tester sa clôture).

### Stockage du jeton côté navigateur

| Option | Rechargement | Fermeture de l'onglet | Lisible par un script injecté (XSS) | Envoyé automatiquement (CSRF) |
|---|---|---|---|---|
| Variable en mémoire | perdu | perdu | difficilement | non |
| `sessionStorage` | conservé | supprimé | oui | non |
| `localStorage` | conservé | conservé (jusqu'à l'expiration du jeton) | oui | non |
| Cookie `HttpOnly` | conservé | selon l'expiration du cookie | non | oui |

**Choix : `sessionStorage`.** Il correspond au comportement attendu d'une banque : l'utilisateur reste connecté s'il recharge la page, mais doit se reconnecter s'il ferme l'onglet. Ses contreparties :
- un script malveillant injecté dans la page pourrait lire le jeton ; or un JWT `Bearer` s'utilise tel quel, sans avoir besoin d'être décodé ;
- un lien ouvert dans un nouvel onglet démarre sans session, il faut se reconnecter.

Le risque est limité par la durée courte du jeton (1 h) et par l'échappement automatique d'Angular (`{{ }}` n'exécute jamais de HTML), sans aucun `innerHTML` sur des données utilisateur. La solution la plus robuste face au XSS serait un cookie `HttpOnly` posé par le serveur, au prix d'une protection contre le CSRF (`SameSite`) et d'une configuration CORS avec `credentials` ; le sujet imposant l'en-tête `Authorization: Bearer`, elle n'a pas été retenue.

### Front-end

- **Navigation** : une page d'accueil publique présente la banque et mène à la connexion ou à l'inscription. Un client déjà connecté est redirigé vers ses comptes (guard `guestGuard`), et le logo du header mène à l'accueil pour un visiteur, au tableau de bord pour un client.
- **Couches** : les pages affichent, les services (`AuthStore`, `UsersApi`, `AccountsApi`) parlent à l'API, l'**intercepteur** ajoute le jeton à chaque requête vers l'API et déconnecte l'utilisateur sur un 401, les **guards** protègent les pages.
- Les protections du front servent le **confort** (ne pas afficher une page vide) ; la **sécurité** réelle est assurée par le back.
- Les messages d'erreur affichés sont ceux renvoyés par l'API (par exemple le 409 de la clôture d'un compte non vide).
- Thème : design tokens en propriétés CSS, avec une couche **palette** (couleurs brutes) et une couche **sémantique** (rôles : `--color-bg`, `--color-brand`…), ce qui permettrait d'ajouter un mode sombre sans toucher aux composants. Contrastes vérifiés (WCAG, au moins 4,5:1 pour le texte).

## Recette Postman

La collection est versionnée dans `postman/collections/bank-api/`, au format **Native Git de Postman 12** (un fichier YAML par requête). Elle s'ouvre directement dans Postman 12 en ouvrant le dossier du dépôt.

Organisation : `HealthCheck` à la racine, puis les dossiers **Auth**, **Users** (tests 2 à 18), **Accounts** (tests 19 à 38) et **Operations** (lookup, dépôts, retraits, virements). Chaque requête porte son numéro de test et contient un test automatique sur le code HTTP attendu. Variables de collection : `baseUrl`, `token` (rempli par le login, jamais versionné), `userId`, `accountId`.

## Bilan : ce que TypeScript a apporté

Exemples rencontrés pendant le projet, où le typage a évité une anomalie à l'exécution :

- **`findById` peut renvoyer `null`** : TypeScript oblige à traiter le cas « introuvable » (404) avant d'utiliser le document, au lieu d'un `Cannot read properties of null`.
- **Le corps des requêtes est typé `unknown`** : il doit être vérifié (prédicats de type comme `isJsonObject`, `isAccountType`) avant d'être utilisé, ce qui empêche de faire confiance à des données venant du réseau. Aucun `as` ni `any` dans les validations.
- **Les dates deviennent des chaînes en JSON** : côté front, `createdAt` est typé `string` et non `Date`, ce qui évite un `getFullYear is not a function`.
- **`UpdateAccountBody = Partial<Pick<BankAccount, 'label' | 'type'>>`** : le front ne peut même pas compiler une modification qui enverrait `balanceCents` (règle 4).
- **`Record<AccountType, string>`** pour les libellés : ajouter un type de compte sans son libellé est une erreur de compilation.
- **`strictTemplates`** : une faute de frappe dans un template (`account.balance` au lieu de `balanceCents`) ou un nom de champ de formulaire inexistant est détectée à la compilation, et non par une case vide à l'écran.
- **`expiresIn` de `jsonwebtoken`** n'accepte qu'un nombre ou une durée au format précis : une valeur lue dans `.env` sans conversion aurait été refusée.
- **Augmentation de type de `Request`** : `req.user` est connu partout, et son caractère optionnel oblige à gérer une route qu'on aurait oublié de protéger.
- Options strictes du back (`erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`) : unions plutôt qu'`enum`, imports de types explicites, accès aux tableaux vérifiés.

Limite rencontrée : TypeScript n'empêche pas toutes les erreurs de structure. Une interface déclarée deux fois est **fusionnée silencieusement** ; la maintenance repose aussi sur la discipline d'organisation des fichiers (un fichier, un rôle).

## Limites et pistes d'amélioration

- Historique des transactions consultable (`GET /api/accounts/:id/transactions`) et affichage côté front.
- Limitation du nombre de requêtes sur la recherche par IBAN et sur la connexion.
- Génération de l'IBAN par le serveur.
- Rôle « conseiller » pouvant consulter les comptes de plusieurs clients.
- Tests automatisés (unitaires côté back et front) ; la recette actuelle repose sur Postman.
- Jeton dans un cookie `HttpOnly` et réinitialisation du mot de passe.

## Crédits

- Image de fond de la page d'accueil (`front/public/images/bonesborough.jpg`) : *The Owl House*, Disney, utilisée à titre pédagogique uniquement.
- Polices : Cinzel et Inter (Google Fonts).
- Le logo, les textes et les personnages de démonstration sont des créations fictives réalisées pour ce TP.
