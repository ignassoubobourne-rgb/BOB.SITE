<?php
require_once 'config.php';
header('Content-Type: application/json');

$action = $_POST['action'] ?? $_GET['action'] ?? 'list';

switch ($action) {

    // ---- CRÉER UNE RÉSERVATION ----
    case 'create':
        if (!isLoggedIn()) jsonResponse(['success' => false, 'message' => 'Vous devez être connecté.'], 401);

        $chambre_id  = intval($_POST['chambre_id'] ?? 0);
        $arrivee     = $_POST['date_arrivee'] ?? '';
        $depart      = $_POST['date_depart'] ?? '';
        $nb_pers     = intval($_POST['nb_personnes'] ?? 1);
        $message     = trim($_POST['message_client'] ?? '');

        if (!$chambre_id || !$arrivee || !$depart) {
            jsonResponse(['success' => false, 'message' => 'Tous les champs sont requis.']);
        }

        $d_arrivee = new DateTime($arrivee);
        $d_depart  = new DateTime($depart);
        $today     = new DateTime('today');

        if ($d_arrivee < $today) {
            jsonResponse(['success' => false, 'message' => 'La date d\'arrivée ne peut pas être dans le passé.']);
        }
        if ($d_depart <= $d_arrivee) {
            jsonResponse(['success' => false, 'message' => 'La date de départ doit être après la date d\'arrivée.']);
        }

        $db = getDB();

        // Vérifier la chambre
        $stmt = $db->prepare("SELECT * FROM chambres WHERE id = ?");
        $stmt->execute([$chambre_id]);
        $chambre = $stmt->fetch();
        if (!$chambre) jsonResponse(['success' => false, 'message' => 'Chambre introuvable.']);
        if ($chambre['statut'] !== 'disponible') jsonResponse(['success' => false, 'message' => 'Cette chambre n\'est pas disponible.']);
        if ($nb_pers > $chambre['capacite']) {
            jsonResponse(['success' => false, 'message' => "Cette chambre accepte au maximum {$chambre['capacite']} personne(s)."]);
        }

        // Vérifier conflits
        $stmt = $db->prepare("
            SELECT id FROM reservations
            WHERE chambre_id = ?
              AND statut IN ('en_attente', 'approuvee')
              AND NOT (date_depart <= ? OR date_arrivee >= ?)
        ");
        $stmt->execute([$chambre_id, $arrivee, $depart]);
        if ($stmt->fetch()) {
            jsonResponse(['success' => false, 'message' => 'Cette chambre est déjà réservée pour ces dates.']);
        }

        // Calculer le prix
        $nuits      = $d_arrivee->diff($d_depart)->days;
        $prix_total = $nuits * $chambre['prix_nuit'];

        // Créer la réservation
        $stmt = $db->prepare("
            INSERT INTO reservations (user_id, chambre_id, date_arrivee, date_depart, nb_personnes, prix_total, message_client)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$_SESSION['user_id'], $chambre_id, $arrivee, $depart, $nb_pers, $prix_total, $message]);
        $resa_id = $db->lastInsertId();

        // Notifier le client
        $db->prepare("INSERT INTO notifications (user_id, type, titre, message, reservation_id) VALUES (?, 'nouvelle_reservation', 'Réservation soumise', ?, ?)")
           ->execute([$_SESSION['user_id'], "Votre réservation pour la chambre {$chambre['numero']} du $arrivee au $depart a été soumise. En attente d'approbation.", $resa_id]);

        // Notifier l'admin
        $stmt = $db->prepare("SELECT id FROM users WHERE role = 'admin'");
        $stmt->execute();
        $admins = $stmt->fetchAll();
        foreach ($admins as $admin) {
            $db->prepare("INSERT INTO notifications (user_id, type, titre, message, reservation_id) VALUES (?, 'nouvelle_reservation', 'Nouvelle réservation', ?, ?)")
               ->execute([$admin['id'], "Nouvelle réservation de {$_SESSION['prenom']} {$_SESSION['nom']} pour la chambre {$chambre['numero']} du $arrivee au $depart.", $resa_id]);
        }

        jsonResponse([
            'success' => true,
            'message' => "Réservation soumise avec succès ! Montant total: {$prix_total}€. En attente d'approbation.",
            'reservation_id' => $resa_id
        ]);

    // ---- MES RÉSERVATIONS ----
    case 'mes_reservations':
        if (!isLoggedIn()) jsonResponse(['success' => false, 'message' => 'Non connecté.'], 401);

        $db = getDB();
        $stmt = $db->prepare("
            SELECT r.*, c.numero, c.type, c.etage, c.prix_nuit, c.description
            FROM reservations r
            JOIN chambres c ON r.chambre_id = c.id
            WHERE r.user_id = ?
            ORDER BY r.date_reservation DESC
        ");
        $stmt->execute([$_SESSION['user_id']]);
        jsonResponse(['success' => true, 'reservations' => $stmt->fetchAll()]);

    // ---- TOUTES LES RÉSERVATIONS (admin) ----
    case 'all':
        if (!isAdmin()) jsonResponse(['success' => false, 'message' => 'Accès refusé.'], 403);

        $db = getDB();
        $statut = $_GET['statut'] ?? '';
        $sql = "
            SELECT r.*, c.numero, c.type, c.etage, c.prix_nuit,
                   u.nom, u.prenom, u.email, u.telephone
            FROM reservations r
            JOIN chambres c ON r.chambre_id = c.id
            JOIN users u ON r.user_id = u.id
        ";
        $params = [];
        if ($statut) { $sql .= " WHERE r.statut = ?"; $params[] = $statut; }
        $sql .= " ORDER BY r.date_reservation DESC";

        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        jsonResponse(['success' => true, 'reservations' => $stmt->fetchAll()]);

    // ---- APPROUVER / REFUSER (admin) ----
    case 'update_statut':
        if (!isAdmin()) jsonResponse(['success' => false, 'message' => 'Accès refusé.'], 403);

        $id           = intval($_POST['id'] ?? 0);
        $statut       = $_POST['statut'] ?? '';
        $msg_admin    = trim($_POST['message_admin'] ?? '');

        if (!in_array($statut, ['approuvee', 'refusee', 'annulee', 'terminee'])) {
            jsonResponse(['success' => false, 'message' => 'Statut invalide.']);
        }

        $db = getDB();
        $stmt = $db->prepare("SELECT r.*, c.numero, c.id as cid, u.id as uid, u.prenom, u.nom FROM reservations r JOIN chambres c ON r.chambre_id = c.id JOIN users u ON r.user_id = u.id WHERE r.id = ?");
        $stmt->execute([$id]);
        $resa = $stmt->fetch();
        if (!$resa) jsonResponse(['success' => false, 'message' => 'Réservation introuvable.']);

        $db->prepare("UPDATE reservations SET statut = ?, message_admin = ? WHERE id = ?")->execute([$statut, $msg_admin, $id]);

        // Mettre à jour statut chambre si approuvée
        if ($statut === 'approuvee') {
            $db->prepare("UPDATE chambres SET statut = 'occupee' WHERE id = ?")->execute([$resa['cid']]);
        } elseif (in_array($statut, ['refusee', 'annulee', 'terminee'])) {
            $db->prepare("UPDATE chambres SET statut = 'disponible' WHERE id = ?")->execute([$resa['cid']]);
        }

        // Notifier le client
        $labels = ['approuvee' => '✅ Approuvée', 'refusee' => '❌ Refusée', 'annulee' => '🚫 Annulée', 'terminee' => '✔️ Terminée'];
        $label = $labels[$statut] ?? $statut;
        $notifMsg = "Votre réservation pour la chambre {$resa['numero']} (du {$resa['date_arrivee']} au {$resa['date_depart']}) a été : $label.";
        if ($msg_admin) $notifMsg .= " Message: $msg_admin";

        $type_notif = $statut === 'approuvee' ? 'approbation' : ($statut === 'refusee' ? 'refus' : 'annulation');
        $db->prepare("INSERT INTO notifications (user_id, type, titre, message, reservation_id) VALUES (?, ?, ?, ?, ?)")
           ->execute([$resa['uid'], $type_notif, "Réservation $label", $notifMsg, $id]);

        jsonResponse(['success' => true, 'message' => "Réservation $label avec succès."]);

    // ---- ANNULER (client) ----
    case 'annuler':
        if (!isLoggedIn()) jsonResponse(['success' => false, 'message' => 'Non connecté.'], 401);

        $id = intval($_POST['id'] ?? 0);
        $db = getDB();
        $stmt = $db->prepare("SELECT r.*, c.numero, c.id as cid FROM reservations r JOIN chambres c ON r.chambre_id = c.id WHERE r.id = ? AND r.user_id = ?");
        $stmt->execute([$id, $_SESSION['user_id']]);
        $resa = $stmt->fetch();

        if (!$resa) jsonResponse(['success' => false, 'message' => 'Réservation introuvable.']);
        if (!in_array($resa['statut'], ['en_attente', 'approuvee'])) {
            jsonResponse(['success' => false, 'message' => 'Cette réservation ne peut pas être annulée.']);
        }

        $db->prepare("UPDATE reservations SET statut = 'annulee' WHERE id = ?")->execute([$id]);
        $db->prepare("UPDATE chambres SET statut = 'disponible' WHERE id = ?")->execute([$resa['cid']]);

        // Notifier admin
        $stmt = $db->prepare("SELECT id FROM users WHERE role = 'admin'");
        $stmt->execute();
        foreach ($stmt->fetchAll() as $admin) {
            $db->prepare("INSERT INTO notifications (user_id, type, titre, message, reservation_id) VALUES (?, 'annulation', 'Réservation annulée', ?, ?)")
               ->execute([$admin['id'], "{$_SESSION['prenom']} {$_SESSION['nom']} a annulé sa réservation pour la chambre {$resa['numero']}.", $id]);
        }

        jsonResponse(['success' => true, 'message' => 'Réservation annulée avec succès.']);

    default:
        jsonResponse(['success' => false, 'message' => 'Action invalide.'], 400);
}
?>
