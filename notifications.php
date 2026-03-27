<?php
require_once 'config.php';
header('Content-Type: application/json');

$action = $_POST['action'] ?? $_GET['action'] ?? 'list';

switch ($action) {

    case 'list':
        if (!isLoggedIn()) jsonResponse(['success' => false, 'message' => 'Non connecté.'], 401);
        $db = getDB();
        $stmt = $db->prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY date_creation DESC LIMIT 50");
        $stmt->execute([$_SESSION['user_id']]);
        $notifs = $stmt->fetchAll();

        $unread = $db->prepare("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND lu = 0");
        $unread->execute([$_SESSION['user_id']]);
        $count = $unread->fetchColumn();

        jsonResponse(['success' => true, 'notifications' => $notifs, 'unread_count' => (int)$count]);

    case 'mark_read':
        if (!isLoggedIn()) jsonResponse(['success' => false, 'message' => 'Non connecté.'], 401);
        $id = intval($_POST['id'] ?? 0);
        $db = getDB();
        if ($id) {
            $db->prepare("UPDATE notifications SET lu = 1 WHERE id = ? AND user_id = ?")->execute([$id, $_SESSION['user_id']]);
        } else {
            $db->prepare("UPDATE notifications SET lu = 1 WHERE user_id = ?")->execute([$_SESSION['user_id']]);
        }
        jsonResponse(['success' => true]);

    case 'count':
        if (!isLoggedIn()) jsonResponse(['success' => false, 'message' => 'Non connecté.'], 401);
        $db = getDB();
        $stmt = $db->prepare("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND lu = 0");
        $stmt->execute([$_SESSION['user_id']]);
        jsonResponse(['success' => true, 'count' => (int)$stmt->fetchColumn()]);

    default:
        jsonResponse(['success' => false, 'message' => 'Action invalide.'], 400);
}
?>
