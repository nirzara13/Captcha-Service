# 🛡️ CaptchaService

Service SaaS de génération de CAPTCHA inspiré de Google reCAPTCHA.
Projet pédagogique NFE114 - Systèmes d'information web.

## 🚀 Fonctionnalités

- API REST authentifiée par Bearer Token (RFC 6750)
- 3 types de CAPTCHA : canvas texte, calcul math, sélection couleur
- Architecture par plugins extensible
- Documentation complète + démo d'intégration

## 🛠️ Stack technique

- **Backend** : Node.js + Express
- **Base de données** : MySQL via Laragon
- **Sécurité** : bcrypt + crypto.randomBytes + UUID v4 + express-rate-limit

## 📦 Installation

1. Cloner le projet
2. `npm install`
3. Créer la base `captchas_db` dans phpMyAdmin
4. Copier `.env.example` en `.env` et remplir les variables
5. `node server.js`
6. Ouvrir http://localhost:3000

## 📚 Documentation

Voir la documentation complète dans `/docs`.

