window.TRANSLATIONS = {
  en: {
    nav_home: "Home", nav_python: "Python", nav_training: "Training", nav_review: "Review",
    nav_certificate: "Certificates", nav_audit: "Audit", nav_precommit: "Pre-registrations", nav_contact: "Contact",

    eyebrow: "Verification",
    head_title: "Check a certificate",
    head_sub: "Paste the certificate file the holder gave you, or drop it below. Your browser checks its signature against AILINK's public key. Nothing is uploaded, no record of the check is kept, and there is no directory of students to search &mdash; which is the point: we cannot leak a list we never built.",

    paste_label: "Certificate file contents (JSON)",
    paste_ph: '{ "badge": { ... }, "signature": "..." }',
    verify_btn: "Verify", file_btn: "Choose a file", sample_btn: "Load the sample",

    v_ok: "Genuine &mdash; signed by AILINK and unaltered.",
    v_empty: "Paste a certificate first.",
    v_notjson: "That is not a certificate file.",
    v_notjson_d: "The file should be JSON, exactly as issued. Opening it in a word processor and saving it again will break it.",
    v_shape: "That JSON is not an AILINK certificate.",
    v_shape_d: "A certificate carries a <code>badge</code> object and a <code>signature</code>.",
    v_algo: "Unknown signature algorithm:",
    v_bad: "Not valid.",
    v_bad_d: "The signature does not match the contents. Either this was not issued by AILINK, or something in it has been changed since &mdash; a date, a name, a single character.",
    v_nocrypto: "This browser cannot verify signatures.",
    v_nocrypto_d: "Verification needs the Web Crypto API over a secure connection (https).",
    v_noed: "This browser does not support Ed25519 signatures.",
    v_noed_d: "Try a current version of Chrome, Edge, Firefox or Safari. The certificate may still be perfectly valid.",
    v_nosample: "Could not load the sample file.",

    f_holder: "Holder", f_course: "Course", f_completed: "Completed",
    f_hours: "Hours", f_id: "Certificate", f_repo: "Work",
    demo_key: "This site is still carrying the demo issuer key, so this check proves nothing yet.",

    what_t: "What a pass does and does not mean",
    what_b: "A pass means the file was signed by AILINK and has not been altered since &mdash; not one character of the name, course or date. It does not prove the person handing it to you is the holder named on it, any more than a signed letter does. For that, look at the repository the certificate points to: the work itself is the credential, and it is far harder to borrow than a document.",
    self_t: "Who issues this",
    self_b: "AILINK issues these certificates itself. They are not a diploma, not a licence, and carry no recognition from any ministry or professional order. They say that someone sat the course and did the work, signed by the person who marked it. Treat them as exactly that much.",
    footer_license: "Code MIT &middot; Content CC BY 4.0"
  },

  fr: {
    nav_home: "Accueil", nav_python: "Python", nav_training: "Formation", nav_review: "R&eacute;vision",
    nav_certificate: "Certificats", nav_audit: "Audit", nav_precommit: "Préenregistrements", nav_contact: "Contact",

    eyebrow: "V&eacute;rification",
    head_title: "V&eacute;rifier un certificat",
    head_sub: "Collez le fichier de certificat que le titulaire vous a remis, ou d&eacute;posez-le ci-dessous. Votre navigateur en v&eacute;rifie la signature avec la cl&eacute; publique d'AILINK. Rien n'est t&eacute;l&eacute;vers&eacute;, aucune trace de la v&eacute;rification n'est conserv&eacute;e et il n'existe aucun annuaire d'&eacute;tudiants &agrave; consulter &mdash; c'est voulu : on ne peut pas divulguer une liste qu'on n'a jamais constitu&eacute;e.",

    paste_label: "Contenu du fichier de certificat (JSON)",
    paste_ph: '{ "badge": { ... }, "signature": "..." }',
    verify_btn: "V&eacute;rifier", file_btn: "Choisir un fichier", sample_btn: "Charger l'exemple",

    v_ok: "Authentique &mdash; sign&eacute; par AILINK et non modifi&eacute;.",
    v_empty: "Collez d'abord un certificat.",
    v_notjson: "Ce n'est pas un fichier de certificat.",
    v_notjson_d: "Le fichier doit &ecirc;tre du JSON, exactement tel qu'&eacute;mis. L'ouvrir dans un traitement de texte et le r&eacute;enregistrer le corrompt.",
    v_shape: "Ce JSON n'est pas un certificat AILINK.",
    v_shape_d: "Un certificat contient un objet <code>badge</code> et une <code>signature</code>.",
    v_algo: "Algorithme de signature inconnu :",
    v_bad: "Non valide.",
    v_bad_d: "La signature ne correspond pas au contenu. Soit ce certificat n'a pas &eacute;t&eacute; &eacute;mis par AILINK, soit quelque chose y a &eacute;t&eacute; modifi&eacute; depuis &mdash; une date, un nom, un seul caract&egrave;re.",
    v_nocrypto: "Ce navigateur ne peut pas v&eacute;rifier les signatures.",
    v_nocrypto_d: "La v&eacute;rification exige l'API Web Crypto sur une connexion s&eacute;curis&eacute;e (https).",
    v_noed: "Ce navigateur ne prend pas en charge les signatures Ed25519.",
    v_noed_d: "Essayez une version r&eacute;cente de Chrome, Edge, Firefox ou Safari. Le certificat peut rester parfaitement valide.",
    v_nosample: "Impossible de charger le fichier d'exemple.",

    f_holder: "Titulaire", f_course: "Cours", f_completed: "Termin&eacute; le",
    f_hours: "Heures", f_id: "Certificat", f_repo: "Travaux",
    demo_key: "Ce site utilise encore la cl&eacute; d'&eacute;mission de d&eacute;monstration ; cette v&eacute;rification ne prouve donc rien pour l'instant.",

    what_t: "Ce qu'une v&eacute;rification r&eacute;ussie signifie &mdash; et ne signifie pas",
    what_b: "Une v&eacute;rification r&eacute;ussie signifie que le fichier a &eacute;t&eacute; sign&eacute; par AILINK et n'a pas &eacute;t&eacute; modifi&eacute; depuis &mdash; pas un seul caract&egrave;re du nom, du cours ou de la date. Elle ne prouve pas que la personne qui vous le remet est bien le titulaire nomm&eacute;, pas plus qu'une lettre sign&eacute;e ne le ferait. Pour cela, regardez le d&eacute;p&ocirc;t de code vers lequel pointe le certificat : le travail lui-m&ecirc;me est le titre, et il est bien plus difficile &agrave; emprunter qu'un document.",
    self_t: "Qui d&eacute;livre ces certificats",
    self_b: "AILINK d&eacute;livre elle-m&ecirc;me ces certificats. Ce ne sont ni un dipl&ocirc;me, ni un permis, et ils ne comportent aucune reconnaissance d'un minist&egrave;re ou d'un ordre professionnel. Ils attestent que quelqu'un a suivi le cours et fait le travail, sign&eacute; par la personne qui l'a corrig&eacute;. Ne leur accordez pas plus que cela.",
    footer_license: "Code MIT &middot; Contenu CC BY 4.0"
  }
};
