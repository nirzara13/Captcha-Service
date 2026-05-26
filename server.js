// ─────────────────────────────────────────────────────────────
// SERVICE CAPTCHA SAAS - Serveur principal
// ─────────────────────────────────────────────────────────────
// Charge les variables d'environnement depuis le fichier .env
// (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, PORT, DEMO_API_KEY)
require('dotenv').config()

// Modules externes (installés via npm)
const express = require('express')          // Framework serveur HTTP
const mysql = require('mysql2/promise')     // Driver MySQL avec support async/await
const bcrypt = require('bcrypt')            // Hachage sécurisé des mots de passe

// Modules natifs de Node.js (pas besoin de les installer)
const crypto = require('crypto')            // Génération sécurisée de clés et UUID
const fs = require('fs')                    // Lecture du système de fichiers
const path = require('path')                // Construction de chemins compatibles tous OS

// Initialisation de l'application Express
const app = express()
const PORT = process.env.PORT || 3000


const rateLimit = require('express-rate-limit')

// Limite : 100 requêtes par 15 minutes par clé API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 100,                   // 100 requêtes max
  message: { error: 'Trop de requêtes, réessayez plus tard' },
  keyGenerator: (req) => req.headers.authorization || req.ip
})

// Applique sur les routes captcha
app.use('/api/v1/captcha', apiLimiter)

// Middleware : parse le corps des requêtes JSON automatiquement
app.use(express.json())

// Sert les fichiers statiques du dossier public/ à la racine
// → http://localhost:3000/index.html sert public/index.html
app.use(express.static('public'))

// ─────────────────────────────────────────────────────────────
// CONNEXION MYSQL
// ─────────────────────────────────────────────────────────────
// On utilise un pool de connexions plutôt qu'une connexion unique
// pour gérer plusieurs requêtes simultanées sans saturer la BDD
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
})

// ─────────────────────────────────────────────────────────────
// CHARGEMENT AUTOMATIQUE DES PLUGINS CAPTCHA
// ─────────────────────────────────────────────────────────────
// Architecture modulaire : chaque type de CAPTCHA est un dossier
// indépendant dans captchas/ avec un plugin.js qui exporte
// generate() et verify(). Le serveur ne sait rien des CAPTCHA
// spécifiques, il appelle juste ces deux fonctions.
const captchaPlugins = {}
const pluginsDir = path.join(__dirname, 'captchas')

// Lecture synchrone du dossier captchas/ au démarrage
fs.readdirSync(pluginsDir, { withFileTypes: true })
  .filter(d => d.isDirectory())                              // On ne garde que les dossiers
  .forEach(d => {
    const pluginPath = path.join(pluginsDir, d.name, 'plugin.js')
    if (fs.existsSync(pluginPath)) {
      captchaPlugins[d.name] = require(pluginPath)           // Import du plugin
      console.log(`✓ Captcha chargé : ${d.name}`)
    }
  })

// ─────────────────────────────────────────────────────────────
// ROUTE D'INJECTION : sert les render.html avec la clé démo
// ─────────────────────────────────────────────────────────────
// Quand le navigateur demande /captchas-ui/<type>/render.html,
// le serveur lit le fichier, remplace {{API_KEY}} par la clé démo
// stockée dans le .env, et renvoie le HTML personnalisé.
// → La clé n'apparaît JAMAIS dans le code source commité.
app.get('/captchas-ui/:type/render.html', (req, res) => {
  const type = req.params.type
  const filePath = path.join(pluginsDir, type, 'render.html')

  // Vérification que le fichier existe (sécurité contre traversée de chemin)
  if (!captchaPlugins[type] || !fs.existsSync(filePath)) {
    return res.status(404).send('Captcha introuvable')
  }

  // Lecture du fichier en UTF-8
  const html = fs.readFileSync(filePath, 'utf8')

  // Remplacement du placeholder par la vraie clé démo
  const personalized = html.replace(/\{\{API_KEY\}\}/g, process.env.DEMO_API_KEY || '')

  // Renvoi du HTML personnalisé au navigateur
  res.type('html').send(personalized)
})

// ─────────────────────────────────────────────────────────────
// MIDDLEWARE : vérifie la clé API dans le header Authorization
// ─────────────────────────────────────────────────────────────
// Le client envoie : "Authorization: Bearer <clé>"
// On extrait la clé, on la cherche en BDD, on attache l'userId
// à la requête pour les routes suivantes.
async function requireApiKey(req, res, next) {
  const auth = req.headers.authorization || ''

  // Si format Bearer, on retire le préfixe ; sinon on prend tel quel
  const apiKey = auth.startsWith('Bearer ')
    ? auth.slice(7).trim()
    : auth.trim()

  if (!apiKey) {
    return res.status(401).json({ error: 'Clé API manquante' })
  }

  // Recherche de l'utilisateur correspondant à cette clé
  const [rows] = await db.query(
    'SELECT id FROM users WHERE api_key = ?',
    [apiKey]
  )

  if (rows.length === 0) {
    return res.status(401).json({ error: 'Clé API invalide' })
  }

  // L'userId est attaché à req pour que les routes suivantes y accèdent
  req.userId = rows[0].id
  next()
}

// ─────────────────────────────────────────────────────────────
// POST /api/v1/auth/register
// Inscription d'un nouveau développeur, renvoie sa clé API
// ─────────────────────────────────────────────────────────────
app.post('/api/v1/auth/register', async (req, res) => {
  const { email, password } = req.body

  // Validation : les deux champs sont obligatoires
  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' })
  }

  try {
    // Hash du mot de passe avec bcrypt (cost factor 10 = ~100ms de calcul)
    // Cost 10 est le standard recommandé pour 2024-2026
    const hash = await bcrypt.hash(password, 10)

    // Génération d'une clé API cryptographiquement sûre
    // 32 octets = 256 bits d'entropie, convertis en hexadécimal (64 caractères)
    const apiKey = crypto.randomBytes(32).toString('hex')

    // Insertion en BDD - la contrainte UNIQUE sur email peut lever une erreur
    await db.query(
      'INSERT INTO users (email, password_hash, api_key) VALUES (?, ?, ?)',
      [email, hash, apiKey]
    )

    res.json({ success: true, api_key: apiKey })

  } catch (err) {
    // Erreur spécifique : email déjà utilisé (contrainte UNIQUE)
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email déjà utilisé' })
    }
    res.status(500).json({ error: err.message })
  }
})

// ─────────────────────────────────────────────────────────────
// POST /api/v1/auth/login
// Connexion d'un développeur existant, renvoie sa clé API
// ─────────────────────────────────────────────────────────────
app.post('/api/v1/auth/login', async (req, res) => {
  const { email, password } = req.body

  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' })
  }

  // Récupération du user par son email
  const [rows] = await db.query(
    'SELECT id, password_hash, api_key FROM users WHERE email = ?',
    [email]
  )

  // Message générique pour éviter l'énumération d'utilisateurs
  // (on ne dit pas si c'est l'email ou le mot de passe qui est faux)
  if (rows.length === 0) {
    return res.status(401).json({ error: 'Identifiants invalides' })
  }

  const user = rows[0]

  // bcrypt.compare rejoue le hachage avec le salt stocké dans le hash
  // Le mot de passe en clair n'est jamais déchiffré
  const valid = await bcrypt.compare(password, user.password_hash)

  if (!valid) {
    return res.status(401).json({ error: 'Identifiants invalides' })
  }

  res.json({ success: true, api_key: user.api_key })
})

// ─────────────────────────────────────────────────────────────
// POST /api/v1/captcha/generate
// Génère un nouveau CAPTCHA d'un type donné (auth requise)
// ─────────────────────────────────────────────────────────────
app.post('/api/v1/captcha/generate', requireApiKey, async (req, res) => {
  // Type demandé, ou premier plugin disponible par défaut
  const type = req.body.type || Object.keys(captchaPlugins)[0]
  const plugin = captchaPlugins[type]

  if (!plugin) {
    return res.status(404).json({ error: `Type de captcha inconnu : ${type}` })
  }

  // Appel à la fonction generate() du plugin
  // Retourne { solution (secrète), payload (données pour le client) }
  const { solution, payload } = plugin.generate()

  // UUID v4 imprévisible (~10^36 possibilités, anti brute-force)
  const captchaId = crypto.randomUUID()

  // Expiration dans 120 secondes = 2 minutes
  const expiresAt = new Date(Date.now() + 120 * 1000)

  // Stockage de la session en BDD
  // La solution n'est JAMAIS envoyée au client, elle reste ici
  await db.query(
    'INSERT INTO captcha_sessions (id, user_id, type_key, solution, expires_at) VALUES (?, ?, ?, ?, ?)',
    [captchaId, req.userId, type, solution, expiresAt]
  )

  // Réponse au client : seulement ce qu'il a besoin de savoir
  res.json({
    captcha_id: captchaId,
    type,
    payload,
    expires_in: 120,
    // Lien HATEOAS (règle n°4 REST) : où vérifier la réponse
    links: {
      verify: '/api/v1/captcha/verify'
    }
  })
})

// ─────────────────────────────────────────────────────────────
// POST /api/v1/captcha/verify
// Vérifie la réponse de l'utilisateur (auth requise)
// ─────────────────────────────────────────────────────────────
app.post('/api/v1/captcha/verify', requireApiKey, async (req, res) => {
  const { captcha_id, answer } = req.body

  if (!captcha_id || answer === undefined) {
    return res.status(400).json({ error: 'captcha_id et answer requis' })
  }

  // Récupération de la session - on filtre aussi par user_id pour
  // empêcher un user de vérifier les sessions d'un autre
  const [rows] = await db.query(
    'SELECT * FROM captcha_sessions WHERE id = ? AND user_id = ?',
    [captcha_id, req.userId]
  )

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Session captcha introuvable' })
  }

  const session = rows[0]

  // Protection anti-rejeu : une solution ne peut servir qu'une fois
  if (session.solved) {
    return res.status(409).json({ error: 'Captcha déjà utilisé' })
  }

  // Expiration : 410 Gone = la ressource a expiré
  if (new Date(session.expires_at) < new Date()) {
    return res.status(410).json({ error: 'Captcha expiré' })
  }

  // Appel à la fonction verify() du plugin avec la bonne convention :
  // verify(réponseUtilisateur, solutionAttendue)
  const plugin = captchaPlugins[session.type_key]
  const success = plugin.verify(answer, session.solution)

  // Si réussi, on marque la session comme utilisée (anti-rejeu)
  if (success) {
    await db.query(
      'UPDATE captcha_sessions SET solved = TRUE WHERE id = ?',
      [captcha_id]
    )
  }

  res.json({ success })
})

// ─────────────────────────────────────────────────────────────
// GET /captchas
// Liste publique des types de CAPTCHA disponibles (galerie)
// ─────────────────────────────────────────────────────────────
app.get('/captchas', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM captchas ORDER BY id')
  res.json(rows)
})

// ─────────────────────────────────────────────────────────────
// DÉMARRAGE DU SERVEUR
// ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`)
})






module.exports = {
  // Métadonnées pour la galerie et la doc
  meta: {
    name: "...",
    author: "...",
    description: "..."
  },

  // Génère un nouveau CAPTCHA
  // Renvoie { solution, payload }
  generate() {
    return {
      solution: "réponse attendue",
      payload: { /* données pour le client */ }
    }
  },

  // Vérifie la réponse
  // userAnswer = ce que l'utilisateur a tapé
  // solution = ce qui a été stocké en BDD
  verify(userAnswer, solution) {
    return /* booléen */
  }
}