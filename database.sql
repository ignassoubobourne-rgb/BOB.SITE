-- ============================================
-- HOTEL MANAGEMENT SYSTEM - DATABASE SETUP
-- ============================================

CREATE DATABASE IF NOT EXISTS hotel_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hotel_db;

-- Table des utilisateurs
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    telephone VARCHAR(20),
    mot_de_passe VARCHAR(255) NOT NULL,
    role ENUM('client', 'admin') DEFAULT 'client',
    date_inscription TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des chambres
CREATE TABLE IF NOT EXISTS chambres (
    id INT AUTO_INCREMENT PRIMARY KEY,
    numero VARCHAR(10) UNIQUE NOT NULL,
    type ENUM('Simple', 'Double', 'Suite', 'Deluxe', 'Présidentielle') NOT NULL,
    etage INT NOT NULL,
    prix_nuit DECIMAL(10,2) NOT NULL,
    capacite INT NOT NULL DEFAULT 1,
    description TEXT,
    photo VARCHAR(255),
    statut ENUM('disponible', 'occupee', 'maintenance') DEFAULT 'disponible',
    climatisation TINYINT(1) DEFAULT 1,
    wifi TINYINT(1) DEFAULT 1,
    television TINYINT(1) DEFAULT 1,
    balcon TINYINT(1) DEFAULT 0,
    vue_mer TINYINT(1) DEFAULT 0,
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table des réservations
CREATE TABLE IF NOT EXISTS reservations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    chambre_id INT NOT NULL,
    date_arrivee DATE NOT NULL,
    date_depart DATE NOT NULL,
    nb_personnes INT NOT NULL DEFAULT 1,
    prix_total DECIMAL(10,2) NOT NULL,
    statut ENUM('en_attente', 'approuvee', 'refusee', 'annulee', 'terminee') DEFAULT 'en_attente',
    message_client TEXT,
    message_admin TEXT,
    date_reservation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    date_modification TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (chambre_id) REFERENCES chambres(id) ON DELETE CASCADE
);

-- Table des notifications
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    type ENUM('nouvelle_reservation', 'approbation', 'refus', 'annulation', 'systeme') NOT NULL,
    titre VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    lu TINYINT(1) DEFAULT 0,
    reservation_id INT,
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE SET NULL
);

-- ============================================
-- DONNÉES INITIALES
-- ============================================

-- Administrateur (mot de passe: bobourne2026 - non hashé comme demandé)
INSERT INTO users (nom, prenom, email, telephone, mot_de_passe, role) VALUES
('Bobourne', 'Admin', 'bobourne@gmail.com', '+33 1 23 45 67 89', 'bobourne2026', 'admin');

-- Chambres de l'hôtel
INSERT INTO chambres (numero, type, etage, prix_nuit, capacite, description, statut, climatisation, wifi, television, balcon, vue_mer) VALUES
('101', 'Simple', 1, 89.00, 1, 'Chambre simple confortable avec vue sur le jardin. Idéale pour les voyageurs solo.', 'disponible', 1, 1, 1, 0, 0),
('102', 'Simple', 1, 89.00, 1, 'Chambre simple lumineuse avec bureau de travail. Parfaite pour les professionnels.', 'disponible', 1, 1, 1, 0, 0),
('103', 'Double', 1, 139.00, 2, 'Chambre double avec grand lit king-size. Vue sur la cour intérieure paisible.', 'disponible', 1, 1, 1, 0, 0),
('201', 'Double', 2, 149.00, 2, 'Chambre double spacieuse avec balcon. Vue panoramique sur la ville.', 'disponible', 1, 1, 1, 1, 0),
('202', 'Double', 2, 149.00, 2, 'Chambre double élégante avec salle de bain luxueuse et baignoire.', 'disponible', 1, 1, 1, 0, 0),
('203', 'Deluxe', 2, 199.00, 2, 'Chambre Deluxe avec salon séparé, minibar et service de chambre 24h/24.', 'disponible', 1, 1, 1, 1, 0),
('301', 'Suite', 3, 289.00, 3, 'Suite luxueuse avec salon, chambre séparée et jacuzzi. Vue imprenable sur la mer.', 'disponible', 1, 1, 1, 1, 1),
('302', 'Suite', 3, 289.00, 3, 'Suite junior avec coin salon et terrasse privée. Vue sur les jardins.', 'disponible', 1, 1, 1, 1, 0),
('303', 'Deluxe', 3, 219.00, 2, 'Chambre Deluxe supérieure avec dressing et accès au salon VIP.', 'disponible', 1, 1, 1, 0, 0),
('401', 'Présidentielle', 4, 599.00, 4, 'Suite Présidentielle avec 2 chambres, salon, salle à manger, terrasse et vue mer 360°.', 'disponible', 1, 1, 1, 1, 1),
('104', 'Simple', 1, 79.00, 1, 'Chambre simple économique, fonctionnelle et bien située.', 'disponible', 1, 1, 0, 0, 0),
('204', 'Double', 2, 159.00, 3, 'Chambre familiale avec lit double et lit simple supplémentaire.', 'disponible', 1, 1, 1, 0, 0);

-- Notifications de bienvenue pour l'admin
INSERT INTO notifications (user_id, type, titre, message) VALUES
(1, 'systeme', 'Bienvenue dans le système', 'Le système de gestion hôtelière a été initialisé avec succès. Toutes les chambres sont disponibles.');
