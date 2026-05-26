// Plugin Captcha Mathématique
// Auteur : Démonstration
// Génère une opération arithmétique simple à résoudre

module.exports = {
  meta: {
    name: "Captcha Mathématique",
    author: "Démonstration",
    description: "Une opération arithmétique simple (addition ou soustraction)"
  },

  // Génère une opération aléatoire et sa solution
  generate() {
    const a = Math.floor(Math.random() * 10) + 1   // entre 1 et 10
    const b = Math.floor(Math.random() * 10) + 1   // entre 1 et 10
    const operations = ['+', '-', '×']
    const op = operations[Math.floor(Math.random() * operations.length)]

    let result
    if (op === '+') result = a + b
    else if (op === '-') result = a - b
    else result = a * b

    return {
      solution: String(result),
      payload: {
        question: `${a} ${op} ${b} = ?`
      }
    }
  },

  // Vérifie la réponse de l'utilisateur (comparaison en string pour tolérer "5" et 5)
  verify(solution, userAnswer) {
    if (userAnswer === undefined || userAnswer === null) return false
    return solution.trim() === String(userAnswer).trim()
  }
}