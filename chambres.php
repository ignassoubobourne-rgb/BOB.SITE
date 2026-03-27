<?php
require_once 'config.php';
header('Content-Type: application/json');

$action = $_POST['action'] ?? $_GET['action'] ?? 'list';

switch ($action) {

    // ---- LISTE DES CHAMBRES ----
    case 'list':
        $db = getDB();
        $type   = $_GET['type'] ?? '';
        $statut = $_GET['statut'] ?? '';
        $min    = $_GET['min_prix'] ?? '';
        $max    = $_GET['max_prix'] ?? '';

        $where = [];
        $params = [];

        if ($type) { $where[] = "type = ?"; $params[] = $type; }
        if ($statut) { $where[] = "statut = ?"; $params[] = $statut; }
        if ($min) { $where[] = "prix_nuit >= ?"; $params[] = $min; }
        if ($max) { $where[] = "prix_nuit <= ?"; $params[] = $max; }

        $sql = "SELECT * FROM chambres" . ($where ? " WHERE " . implode(" AND ", $where) : "") . " ORDER BY numero";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $chambres = $stmt->fetchAll();

        jsonResponse(['success' => true, 'chambres' => $chambres]);

    // ---- DÉTAIL D'UNE CHAMBRE ----
    case 'detail':
        $id = intval($_GET['id'] ?? 0);
        if (!$id) jsonResponse(['success' => false, 'message' => 'ID invalide.']);

        $db = getDB();
        $stmt = $db->prepare("SELECT * FROM chambres WHERE id = ?");
        $stmt->execute([$id]);
        $chambre = $stmt->fetch();

        if (!$chambre) jsonResponse(['success' => false, 'message' => 'Chambre introuvable.']);

        jsonResponse(['success' => true, 'chambre' => $chambre]);

    // ---- STATISTIQUES CHAMBRES (admin) ----
    case 'stats':
        if (!isAdmin()) jsonResponse(['success' => false, 'message' => 'Accès refusé.'], 403);

        $db = getDB();
        $stats = $db->query("
            SELECT
                COUNT(*) as total,
                SUM(statut = 'disponible') as disponibles,
                SUM(statut = 'occupee') as occupees,
                SUM(statut = 'maintenance') as maintenance,
                (SELECT COUNT(*) FROM reservations WHERE statut = 'en_attente') as en_attente,
                (SELECT COUNT(*) FROM reservations WHERE statut = 'approuvee') as approuvees,
                (SELECT COUNT(*) FROM users WHERE role = 'client') as total_clients
            FROM chambres
        ")->fetch();

        jsonResponse(['success' => true, 'stats' => $stats]);

    // ---- MODIFIER STATUT (admin) ----
    case 'update_statut':
        if (!isAdmin()) jsonResponse(['success' => false, 'message' => 'Accès refusé.'], 403);

        $id = intval($_POST['id'] ?? 0);
        $statut = $_POST['statut'] ?? '';

        if (!in_array($statut, ['disponible', 'occupee', 'maintenance'])) {
            jsonResponse(['success' => false, 'message' => 'Statut invalide.']);
        }

        $db = getDB();
        $db->prepare("UPDATE chambres SET statut = ? WHERE id = ?")->execute([$statut, $id]);
        jsonResponse(['success' => true, 'message' => 'Statut mis à jour.']);

    default:
        jsonResponse(['success' => false, 'message' => 'Action invalide.'], 400);
}
?>
