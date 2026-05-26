// Liste des caractères utilisables dans le CAPTCHA
// On exclut les lettres ambiguës (I, O, 0, 1) pour éviter la confusion utilisateur
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

module.exports = {
  // Métadonnées affichées dans la galerie et la documentation
  meta: {
    name: "Canvas Text",
    author: "Niva",
    description: "4 caractères déformés sur un canvas avec lignes parasites"
  },

  // Génère un nouveau CAPTCHA
  // Retourne un objet { solution, payload }
  // - solution : ce que l'utilisateur devra saisir (gardé secret côté serveur)
  // - payload : données envoyées au navigateur pour l'affichage
  generate() {
    let code = ""
    for (let i = 0; i < 4; i++) {
      code += CHARS[Math.floor(Math.random() * CHARS.length)]
    }
    return {
      solution: code,
      payload: { code }
    }
  },

  // Vérifie si la réponse de l'utilisateur correspond à la solution
  // Retourne true si correct, false sinon
verify(userAnswer, solution)  {
    if (!userAnswer) return false
    return solution.toUpperCase() === String(userAnswer).toUpperCase().trim()
  }
}