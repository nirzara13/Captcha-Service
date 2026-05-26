// Plugin Captcha Couleur
// Auteur : Démonstration
// Affiche une grille de carrés colorés, l'utilisateur doit cliquer
// sur ceux d'une couleur précise

const COULEURS = [
  { nom: 'rouge',  hex: '#E24B4A' },
  { nom: 'bleu',   hex: '#185FA5' },
  { nom: 'vert',   hex: '#639922' },
  { nom: 'jaune',  hex: '#F5A623' },
  { nom: 'violet', hex: '#533AB7' },
  { nom: 'rose',   hex: '#E875A8' }
]

module.exports = {
  meta: {
    name: "Captcha Couleurs",
    author: "Démonstration",
    description: "Sélectionner les carrés d'une couleur spécifique parmi une grille"
  },

  generate() {
    // Tire au sort la couleur "cible" à trouver
    const cibleIndex = Math.floor(Math.random() * COULEURS.length)
    const cible = COULEURS[cibleIndex]

    // Génère 9 carrés avec des couleurs aléatoires, dont 3 à 5 de la couleur cible
    const nbCibles = 3 + Math.floor(Math.random() * 3) // entre 3 et 5
    const carres = []
    for (let i = 0; i < 9; i++) {
      if (i < nbCibles) {
        carres.push({ id: i, couleur: cible.nom, hex: cible.hex })
      } else {
        // Tire une autre couleur (pas la cible)
        let autre
        do {
          autre = COULEURS[Math.floor(Math.random() * COULEURS.length)]
        } while (autre.nom === cible.nom)
        carres.push({ id: i, couleur: autre.nom, hex: autre.hex })
      }
    }

    // Mélange l'ordre des carrés
    for (let i = carres.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = carres[i].id
      carres[i].id = carres[j].id
      carres[j].id = tmp
    }
    carres.sort((a, b) => a.id - b.id)

    // La solution = liste triée des IDs des carrés de la couleur cible
    const solution = carres
      .filter(c => c.couleur === cible.nom)
      .map(c => c.id)
      .sort((a, b) => a - b)
      .join(',')

    return {
      solution,
      payload: {
        cible: cible.nom,
        carres: carres.map(c => ({ id: c.id, hex: c.hex }))
      }
    }
  },

  verify(solution, userAnswer) {
    if (!userAnswer) return false
    // La réponse de l'utilisateur doit être une liste d'IDs triée et identique
    const userIds = String(userAnswer)
      .split(',')
      .map(x => parseInt(x.trim()))
      .filter(x => !isNaN(x))
      .sort((a, b) => a - b)
      .join(',')
    return userIds === solution
  }
}