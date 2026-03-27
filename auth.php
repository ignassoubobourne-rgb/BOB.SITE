<?php
require_once 'config.php';
header('Content-Type: application/json');

$action = $_POST['action'] ?? $_GET['action'] ?? '';

switch ($action) {

    // ---- INSCRIPTION ----
    case 'register':
        $nom    = trim($_POST['nom'] ?? '');
        $prenom = trim($_POST['prenom'] ?? '');
        $email  = trim($_POST['email'] ?? '');
        $tel    = trim($_POST['telephone'] ?? '');
        $mdp    = $_POST['mot_de_passe'] ?? '';

        if (!$nom || !$prenom || !$email || !$mdp) {
            jsonResponse(['success' => false, 'message' => 'Tous les champs obligatoires doivent être remplis.']);
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonResponse(['success' => false, 'message' => 'Adresse email invalide.']);
        }
        if (strlen($mdp) < 6) {
            jsonResponse(['success' => false, 'message' => 'Le mot de passe doit contenir au moins 6 caractères.']);
        }

        $db = getDB();
        $stmt = $db->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            jsonResponse(['success' => false, 'message' => 'Cette adresse email est déjà utilisée.']);
        }

        $stmt = $db->prepare("INSERT INTO users (nom, prenom, email, telephone, mot_de_passe, role) VALUES (?,?,?,?,?,'client')");
        $stmt->execute([$nom, $prenom, $email, $tel, $mdp]);
        $userId = $db->lastInsertId();

        // Notification de bienvenue
        $db->prepare("INSERT INTO notifications (user_id, type, titre, message) VALUES (?, 'systeme', 'Bienvenue!', ?)")
           ->execute([$userId, "Bienvenue $prenom $nom ! Votre compte a été créé avec succès. Vous pouvez maintenant réserver une chambre."]);

        jsonResponse(['success' => true, 'message' => 'Compte créé avec succès ! Vous pouvez maintenant vous connecter.']);

    // ---- CONNEXION ----
    case 'login':
        $email = trim($_POST['email'] ?? '');
        $mdp   = $_POST['mot_de_passe'] ?? '';

        if (!$email || !$mdp) {
            jsonResponse(['success' => false, 'message' => 'Email et mot de passe requis.']);
        }

        $db = getDB();
        $stmt = $db->prepare("SELECT * FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if (!$user || $user['mot_de_passe'] !== $mdp) {
            jsonResponse(['success' => false, 'message' => 'Email ou mot de passe incorrect.']);
        }

        $_SESSION['user_id'] = $user['id'];
        $_SESSION['role']    = $user['role'];
        $_SESSION['nom']     = $user['nom'];
        $_SESSION['prenom']  = $user['prenom'];
        $_SESSION['email']   = $user['email'];

        jsonResponse([
            'success' => true,
            'message' => 'Connexion réussie !',
            'user' => [
                'id'     => $user['id'],
                'nom'    => $user['nom'],
                'prenom' => $user['prenom'],
                'email'  => $user['email'],
                'role'   => $user['role']
            ]
        ]);

    // ---- DÉCONNEXION ----
    case 'logout':
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000,
                $p['path'], $p['domain'], $p['secure'], $p['httponly']
            );
        }
        session_destroy();
        jsonResponse(['success' => true, 'message' => 'Déconnexion réussie.']);

    // ---- VÉRIFIER SESSION ----
    case 'check':
        if (isLoggedIn()) {
            jsonResponse([
                'success'   => true,
                'logged_in' => true,
                'user' => [
                    'id'     => $_SESSION['user_id'],
                    'nom'    => $_SESSION['nom'],
                    'prenom' => $_SESSION['prenom'],
                    'email'  => $_SESSION['email'],
                    'role'   => $_SESSION['role']
                ]
            ]);
        } else {
            jsonResponse(['success' => true, 'logged_in' => false]);
        }

    default:
        jsonResponse(['success' => false, 'message' => 'Action invalide.'], 400);
}
?>
