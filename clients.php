<?php
require_once 'config.php';
header('Content-Type: application/json');

if (!isAdmin()) jsonResponse(['success' => false, 'message' => 'Accès refusé.'], 403);

$action = $_POST['action'] ?? $_GET['action'] ?? 'list';

switch ($action) {
    case 'list':
        $db = getDB();
        $stmt = $db->query("
            SELECT u.*,
                COUNT(r.id) as total_reservations,
                SUM(CASE WHEN r.statut = 'approuvee' THEN 1 ELSE 0 END) as reservations_approuvees,
                SUM(CASE WHEN r.statut = 'en_attente' THEN 1 ELSE 0 END) as reservations_attente,
                SUM(r.prix_total) as total_depenses
            FROM users u
            LEFT JOIN reservations r ON u.id = r.user_id
            WHERE u.role = 'client'
            GROUP BY u.id
            ORDER BY u.date_inscription DESC
        ");
        jsonResponse(['success' => true, 'clients' => $stmt->fetchAll()]);

    default:
        jsonResponse(['success' => false, 'message' => 'Action invalide.'], 400);
}
?>
