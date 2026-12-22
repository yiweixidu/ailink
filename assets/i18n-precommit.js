window.TRANSLATIONS = {
  en: {
    nav_home: "Home", nav_python: "Python", nav_training: "Training", nav_review: "Review",
    nav_certificate: "Certificates", nav_audit: "Audit", nav_precommit: "Pre-registrations", nav_contact: "Contact",

    eyebrow: "Verification",
    head_title: "Check a pre-registration",
    head_sub: "Before an AILINK review opens a dataset, the analysis plan is hashed and signed with a timestamp. Paste that commitment file here and your browser checks its signature against our public key. Nothing is uploaded and no record of the check is kept.",

    paste_label: "Commitment file contents (JSON)",
    paste_ph: '{ "commitment": { ... }, "signature": "..." }',
    verify_btn: "Verify", file_btn: "Choose a file", sample_btn: "Load the sample",

    v_ok: "Valid &mdash; signed by AILINK and unaltered.",
    v_empty: "Paste a commitment first.",
    v_notjson: "That is not a commitment file.",
    v_notjson_d: "The file should be JSON, exactly as issued. Opening it in a word processor and saving it again will break it.",
    v_shape: "That JSON is not an AILINK commitment.",
    v_shape_d: "A commitment carries a <code>commitment</code> object and a <code>signature</code>.",
    v_algo: "Unknown signature algorithm:",
    v_bad: "Not valid.",
    v_bad_d: "The signature does not match the contents. Either this was not issued by AILINK, or something in it has been changed since &mdash; a date, a hash, a single character.",
    v_nocrypto: "This browser cannot verify signatures.",
    v_nocrypto_d: "Verification needs the Web Crypto API over a secure connection (https).",
    v_noed: "This browser does not support Ed25519 signatures.",
    v_noed_d: "Try a current version of Chrome, Edge, Firefox or Safari. The commitment may still be perfectly valid.",
    v_nosample: "Could not load the sample file.",

    f_engagement: "Engagement", f_client: "Client", f_line: "Service line",
    f_committed: "Signed at (UTC)", f_plan: "Plan file", f_planhash: "Plan SHA-256",
    f_blinded: "Data blinded on arrival", f_inputs: "Input files fixed by this commitment",
    f_amends: "Amends", f_note: "Note",
    yes: "yes", no: "no",
    no_inputs: "No input files were fixed by this commitment: it fixes the plan but not the data it was run on.",
    demo_key: "This site is still carrying the demo issuer key, so this check proves nothing yet.",

    plan_t: "Checking the plan itself",
    plan_b: "The commitment carries the plan&rsquo;s SHA-256, not the plan. If you hold the plan document, hash it yourself &mdash; <code>shasum -a 256 plan.md</code>, or drop it below &mdash; and compare. If the two match, that is the plan that was fixed before the data was opened. The same applies to each raw input file listed in the commitment.",
    hash_btn: "Hash a file to compare",
    hashing: "Hashing\u2026",
    hash_failed: "Could not read that file.",
    match_plan: "matches the plan in this commitment",
    match_input: "matches an input file in this commitment",
    match_none: "matches nothing in this commitment",

    what_t: "What this proves, and what it does not",
    what_b: "A pass means this plan existed in exactly this form at the signing time shown, and has not been altered since. It does not mean the plan was a good one, that the research question was well posed, or that anything in the client&rsquo;s data is sound. It rules out one specific thing: that the analysis was chosen after the answer was known.",
    footer_license: "Code MIT &middot; Content CC BY 4.0"
  },

  fr: {
    nav_home: "Accueil", nav_python: "Python", nav_training: "Formation", nav_review: "R\u00e9vision",
    nav_certificate: "Certificats", nav_audit: "Audit", nav_precommit: "Préenregistrements", nav_contact: "Contact",

    eyebrow: "V\u00e9rification",
    head_title: "V\u00e9rifier un pr\u00e9enregistrement",
    head_sub: "Avant qu'une r\u00e9vision AILINK n'ouvre un jeu de donn\u00e9es, le plan d'analyse est hach\u00e9 et sign\u00e9 avec horodatage. Collez ici ce fichier d'engagement : votre navigateur en v\u00e9rifie la signature avec notre cl\u00e9 publique. Rien n'est t\u00e9l\u00e9vers\u00e9 et aucune trace de la v\u00e9rification n'est conserv\u00e9e.",

    paste_label: "Contenu du fichier d'engagement (JSON)",
    paste_ph: '{ "commitment": { ... }, "signature": "..." }',
    verify_btn: "V\u00e9rifier", file_btn: "Choisir un fichier", sample_btn: "Charger l'exemple",

    v_ok: "Valide &mdash; sign\u00e9 par AILINK et non modifi\u00e9.",
    v_empty: "Collez d'abord un engagement.",
    v_notjson: "Ce n'est pas un fichier d'engagement.",
    v_notjson_d: "Le fichier doit \u00eatre du JSON, exactement tel qu'\u00e9mis. L'ouvrir dans un traitement de texte et le r\u00e9enregistrer le corrompt.",
    v_shape: "Ce JSON n'est pas un engagement AILINK.",
    v_shape_d: "Un engagement contient un objet <code>commitment</code> et une <code>signature</code>.",
    v_algo: "Algorithme de signature inconnu :",
    v_bad: "Non valide.",
    v_bad_d: "La signature ne correspond pas au contenu. Soit ce fichier n'a pas \u00e9t\u00e9 \u00e9mis par AILINK, soit quelque chose y a \u00e9t\u00e9 modifi\u00e9 depuis &mdash; une date, une empreinte, un seul caract\u00e8re.",
    v_nocrypto: "Ce navigateur ne peut pas v\u00e9rifier les signatures.",
    v_nocrypto_d: "La v\u00e9rification exige l'API Web Crypto sur une connexion s\u00e9curis\u00e9e (https).",
    v_noed: "Ce navigateur ne prend pas en charge les signatures Ed25519.",
    v_noed_d: "Essayez une version r\u00e9cente de Chrome, Edge, Firefox ou Safari. L'engagement peut rester parfaitement valide.",
    v_nosample: "Impossible de charger le fichier d'exemple.",

    f_engagement: "Mandat", f_client: "Client", f_line: "Volet de service",
    f_committed: "Sign\u00e9 le (UTC)", f_plan: "Fichier du plan", f_planhash: "SHA-256 du plan",
    f_blinded: "Donn\u00e9es re\u00e7ues \u00e0 l'aveugle", f_inputs: "Fichiers d'entr\u00e9e fix\u00e9s par cet engagement",
    f_amends: "Modifie", f_note: "Note",
    yes: "oui", no: "non",
    no_inputs: "Aucun fichier d'entr\u00e9e n'est fix\u00e9 par cet engagement : il fixe le plan, mais pas les donn\u00e9es sur lesquelles il a \u00e9t\u00e9 ex\u00e9cut\u00e9.",
    demo_key: "Ce site utilise encore la cl\u00e9 d'\u00e9mission de d\u00e9monstration ; cette v\u00e9rification ne prouve donc rien pour l'instant.",

    plan_t: "V\u00e9rifier le plan lui-m\u00eame",
    plan_b: "L'engagement porte le SHA-256 du plan, pas le plan. Si vous d\u00e9tenez le document, hachez-le vous-m\u00eame &mdash; <code>shasum -a 256 plan.md</code>, ou d\u00e9posez-le ci-dessous &mdash; et comparez. Si les deux concordent, c'est bien le plan qui a \u00e9t\u00e9 fix\u00e9 avant l'ouverture des donn\u00e9es. Il en va de m\u00eame pour chaque fichier brut list\u00e9 dans l'engagement.",
    hash_btn: "Hacher un fichier pour comparer",
    hashing: "Hachage\u2026",
    hash_failed: "Impossible de lire ce fichier.",
    match_plan: "correspond au plan de cet engagement",
    match_input: "correspond \u00e0 un fichier d'entr\u00e9e de cet engagement",
    match_none: "ne correspond \u00e0 rien dans cet engagement",

    what_t: "Ce que cela prouve, et ce que cela ne prouve pas",
    what_b: "Une v\u00e9rification r\u00e9ussie signifie que ce plan existait exactement sous cette forme \u00e0 l'heure de signature indiqu\u00e9e, et qu'il n'a pas \u00e9t\u00e9 modifi\u00e9 depuis. Elle ne dit pas que le plan \u00e9tait bon, que la question de recherche \u00e9tait bien pos\u00e9e, ni que les donn\u00e9es du client sont solides. Elle \u00e9carte une chose pr\u00e9cise : que l'analyse ait \u00e9t\u00e9 choisie une fois la r\u00e9ponse connue.",
    footer_license: "Code MIT &middot; Contenu CC BY 4.0"
  }
};
