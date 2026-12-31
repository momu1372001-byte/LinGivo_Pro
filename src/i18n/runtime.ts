export type LingivoLocale = 'ar' | 'en' | 'fr' | 'es' | 'tr';

const catalogs: Record<Exclude<LingivoLocale, 'ar'>, Record<string, string>> = {
  en: {
    'تعلَّم':'Learn','انغمس':'Immerse','القصص':'Stories','تدرّب':'Practice','أنا':'Profile',
    'الإعدادات':'Settings','المتجر':'Store','الإشعارات':'Notifications','اسمك':'Your name','إدارة الحساب':'Account management','الهدف اليومي':'Daily goal','المقرر الرئيسي':'Main course','بريميوم':'Premium','اختيار اللغة':'Choose language','تسجيل الخروج':'Log out','حذف الحساب نهائيًا':'Delete account permanently','تبديل المظهر':'Appearance','إعادة ضبط التقدم':'Reset progress',
    'متعلم Lingivo':'Lingivo learner','حساب ضيف · التقدم على هذا الجهاز فقط':'Guest account · progress is stored on this device only','حساب ضيف · هذا الجهاز فقط':'Guest account · this device only','تعديل':'Edit','إغلاق':'Close','حفظ':'Save','إلغاء':'Cancel','اللغة':'Language','تغيير الاسم':'Change name','الهدف اليومي:':'Daily goal:','إيقاع الدروس والاستماع:':'Lesson and listening pace:','سرعة النطق:':'Speaking speed:','الصوت: يعمل':'Sound: on','الصوت: متوقف':'Sound: off','تلقائي':'System default','داكن':'Dark','فاتح':'Light','حسب إعدادات الجهاز':'Use device settings','مظهر مريح في الإضاءة المنخفضة':'Comfortable in low light','مظهر واضح ومشرق':'Bright, clear appearance',
    'اختر لغة الواجهة المفضلة. سيُحفظ اختيارك على هذا الجهاز.':'Choose your preferred interface language. Your choice is saved on this device.',
    'تم حفظ اختيار اللغة.':'Language preference saved.','العربية':'Arabic','الإنجليزية':'English','الفرنسية':'French','الإسبانية':'Spanish','التركية':'Turkish',
    'سيتم إنهاء جلسة حسابك والعودة إلى شاشة تسجيل الدخول. سيبقى تقدمك المحفوظ في حسابك.':'Your session will end and you will return to the sign-in screen. Your account progress will remain saved.',
    'أنت تستخدم التطبيق كضيف. ستعود إلى شاشة الحساب ويمكنك تسجيل الدخول أو المتابعة كضيف مرة أخرى.':'You are using the app as a guest. You will return to the account screen, where you can sign in or continue as a guest.',
    'تأكيد تسجيل الخروج':'Confirm log out','جارٍ تسجيل الخروج…':'Logging out…','تعذر تسجيل الخروج.':'Could not log out.','تم تسجيل الخروج.':'You have been logged out.',
    'سيتم حذف حسابك وكل تقدمك وإعداداتك من هذا الجهاز.':'Your account, progress, and settings on this device will be deleted.',
    'وسيُحذف حساب تسجيل الدخول نهائيًا من الخدمة.':'Your sign-in account will also be permanently deleted from the service.',
    'وسيتم مسح بيانات الضيف المحلية.':'Your local guest data will be erased.','لا يمكن التراجع عن ذلك.':'This action cannot be undone.','بعد الحذف سيعود التطبيق كأنك تفتحه لأول مرة.':'After deletion, the app will restart as if opened for the first time.',
    'أفهم أن الحذف نهائي':'I understand this deletion is permanent','اكتب «حذف» للتأكيد':'Type “حذف” to confirm','حذف نهائيًا':'Delete permanently','جارٍ حذف الحساب…':'Deleting account…','نسخة احتياطية قبل الحذف':'Back up before deletion',
    'النسخ الاحتياطي ملف JSON محلي يمكنك الاحتفاظ به واستعادته على هذا الجهاز.':'The backup is a local JSON file that you can keep and restore on this device.',
    'النسخ الاحتياطي محلي؛ لا يتم رفع البيانات إلى قاعدة بيانات أو خدمة خارجية.':'Backups are local; data is not uploaded to a database or external service.',
    'تصدير نسخة احتياطية JSON':'Export JSON backup','استيراد نسخة احتياطية':'Import backup','فتح صفحة تسجيل الدخول وإدارة الحساب':'Open sign-in and account management','لدي حساب — تسجيل الدخول':'I have an account — Sign in','تغيير كلمة المرور وإدارة بيانات الدخول':'Change password and manage sign-in details',
    'خفيف':'Light','عادي':'Standard','جاد':'Focused','مكثّف':'Intensive','5 دقائق':'5 minutes','10 دقائق':'10 minutes','20 دقيقة':'20 minutes','30 دقيقة':'30 minutes','تم تحديث هدفك اليومي.':'Daily goal updated.',
    'سيتم مسح نقاط XP والمواظبة والتقدم والكلمات والإنجازات المحلية. لن يمكن التراجع.':'XP, streaks, progress, vocabulary, and local achievements will be erased. This cannot be undone.',
    'اضغط مرة ثانية لتأكيد إعادة ضبط تقدمك. سيبقى اسمك ومظهرك، لكن ستُمسح نقاطك ودروسك وإنجازاتك.':'Press again to confirm the reset. Your name and appearance will remain, but points, lessons, and achievements will be cleared.',
    'متابعة إعادة الضبط':'Continue reset','نعم، أعد ضبط التقدم':'Yes, reset progress','تمت إعادة ضبط التقدم.':'Progress has been reset.',
    'جارٍ تحميل المحتوى…':'Loading content…','تعذّر تحميل المحتوى. حاول إعادة تحميل الصفحة.':'Could not load content. Please reload the page.','لم يتم العثور على هذا الدرس.':'Lesson not found.','لم يتم العثور على هذه الوحدة.':'Unit not found.','جارٍ تحميل القسم…':'Loading section…','جارٍ تحميل وحدات المقرر…':'Loading course units…',
    'ابدأ':'Start','التالي':'Next','السابق':'Previous','تحقق':'Check','إعادة المحاولة':'Try again','إنهاء':'Finish','العودة':'Back','رجوع':'Back','بحث':'Search','ابحث':'Search','ابدأ التعلم':'Start learning','متابعة التعلم':'Continue learning','تقدمك':'Your progress','المستوى':'Level','الدروس':'Lessons','درس':'Lesson','كلمات':'Words','مراجعة':'Review','تدريب':'Training','استمع':'Listen','تحدث':'Speak','القراءة':'Reading','الكتابة':'Writing','القواعد':'Grammar','المفردات':'Vocabulary','المحادثات':'Dialogues','الاستماع':'Listening','النطق':'Pronunciation','الإنجازات':'Achievements','المكافآت':'Rewards','الملف الشخصي':'Profile','الحساب':'Account','تسجيل الدخول':'Sign in','إنشاء حساب':'Create account','البريد الإلكتروني':'Email','كلمة المرور':'Password','نسيت كلمة المرور؟':'Forgot password?','المتابعة كضيف':'Continue as guest','أو':'or','مرحبًا بك':'Welcome','اسم المستخدم':'Username','إرسال':'Submit','إعادة تعيين كلمة المرور':'Reset password','تم':'Done','ممتاز!':'Excellent!','صحيح':'Correct','إجابة صحيحة':'Correct answer','حاول مرة أخرى':'Try again','لا توجد إشعارات جديدة.':'No new notifications.',
    'رصيدك:':'Your balance:','دروس':'lessons','تقدمك الحالي':'Your current progress','ابدأ تجربة مجانية 7 أيام':'Start a 7-day free trial','نسخة تجريبية محلية: لا يوجد دفع حقيقي أو اشتراك مالي.':'Local demo only: no real payment or paid subscription.',
    "← الرئيسية": "← Home",
    "← العودة إلى التطبيق": "← Back to app",
    "← العودة إلى الوحدات": "← Back to units",
    "← رجوع إلى القصص": "← Back to stories",
    "← خروج من الدرس": "← Exit lesson",
    "احفظ تقدمك وتابع التعلم من أجهزتك.": "Save your progress and keep learning across your devices.",
    "جارٍ التحقق من الجلسة…": "Checking session…",
    "تم تسجيل الدخول": "Signed in",
    "كلمة المرور الجديدة": "New password",
    "حساب جديد": "Create account",
    "أدخل بريدك الإلكتروني لنرسل إليك رابط إعادة تعيين كلمة المرور.": "Enter your email and we will send you a password reset link.",
    "حدث خطأ غير متوقع.": "An unexpected error occurred.",
    "المدرّس الذكي": "AI tutor",
    "اسأل عن الإنجليزية، القواعد، المفردات أو اطلب أمثلة وتمارين. سيشرح لك بالعربية عند الحاجة.": "Ask about English, grammar, vocabulary, or request examples and exercises.",
    "يلزم إعداد Supabase قبل تفعيل المدرّس الذكي.": "Supabase must be configured before the AI tutor can be enabled.",
    "سجّل الدخول من صفحة الحساب لاستخدام هذه الميزة.": "Sign in from the account page to use this feature.",
    "مثال: اشرح لي الفرق بين Present Simple وPresent Continuous.": "Example: Explain the difference between Present Simple and Present Continuous.",
    "يفكر المدرّس الذكي…": "The AI tutor is thinking…",
    "اكتب سؤالك هنا…": "Type your question here…",
    "إرسال السؤال": "Send question",
    "السؤال": "Question",
    "فهم المقروء": "Reading comprehension",
    "أكمل الفراغ": "Fill in the blank",
    "اختر الإجابة": "Choose an answer",
    "إجابة صحيحة! أحسنت": "Correct answer! Well done",
    "ليست الإجابة الصحيحة": "That is not the correct answer",
    "الإجابة الصحيحة:": "Correct answer:",
    "تحقق من الإجابة": "Check answer",
    "اكتمل الدرس": "Lesson completed",
    "نتيجتك في التدريبات": "Your exercise result",
    "العودة إلى قائمة الدروس": "Back to lesson list",
    "تعذر تحميل خطوات هذا الدرس.": "Could not load this lesson’s steps.",
    "المرحلة": "Step",
    "تعلم الكلمات": "Learn the words",
    "الجملة": "Sentence",
    "متابعة": "Continue",
    "تمت القراءة": "Read",
    "لا توجد كلمات مطابقة": "No matching words",
    "أضف كلمات إلى المفضلة من قاموس المفردات لتظهر هنا.": "Add words to favorites from the vocabulary dictionary to see them here.",
    "جرّب كلمة بحث أخرى.": "Try another search term.",
    "ابحث بالإنجليزية أو العربية…": "Search in English or Arabic…",
    "إزالة من المفضلة": "Remove from favorites",
    "إضافة إلى المفضلة": "Add to favorites",
    "دروس مكتملة": "lessons completed",
    "الرئيسية": "Home",
  },
  fr: {
    'تعلَّم':'Apprendre','انغمس':'Immersion','القصص':'Histoires','تدرّب':'Pratiquer','أنا':'Profil',
    'الإعدادات':'Paramètres','المتجر':'Boutique','الإشعارات':'Notifications','اسمك':'Votre nom','إدارة الحساب':'Gestion du compte','الهدف اليومي':'Objectif quotidien','المقرر الرئيسي':'Cours principal','بريميوم':'Premium','اختيار اللغة':'Choisir la langue','تسجيل الخروج':'Se déconnecter','حذف الحساب نهائيًا':'Supprimer définitivement le compte','تبديل المظهر':'Apparence','إعادة ضبط التقدم':'Réinitialiser la progression',
    'متعلم Lingivo':'Apprenant Lingivo','حساب ضيف · التقدم على هذا الجهاز فقط':'Compte invité · progression enregistrée sur cet appareil','حساب ضيف · هذا الجهاز فقط':'Compte invité · cet appareil uniquement','تعديل':'Modifier','إغلاق':'Fermer','حفظ':'Enregistrer','إلغاء':'Annuler','اللغة':'Langue','تغيير الاسم':'Changer de nom','الهدف اليومي:':'Objectif quotidien :','إيقاع الدروس والاستماع:':'Rythme des leçons et de l’écoute :','سرعة النطق:':'Vitesse de prononciation :','الصوت: يعمل':'Son : activé','الصوت: متوقف':'Son : désactivé','تلقائي':'Automatique','داكن':'Sombre','فاتح':'Clair','حسب إعدادات الجهاز':'Selon les réglages de l’appareil','مظهر مريح في الإضاءة المنخفضة':'Confortable en faible luminosité','مظهر واضح ومشرق':'Apparence claire et lumineuse',
    'اختر لغة الواجهة المفضلة. سيُحفظ اختيارك على هذا الجهاز.':'Choisissez la langue de l’interface. Votre choix sera enregistré sur cet appareil.','تم حفظ اختيار اللغة.':'Langue enregistrée.','العربية':'Arabe','الإنجليزية':'Anglais','الفرنسية':'Français','الإسبانية':'Espagnol','التركية':'Turc',
    'سيتم إنهاء جلسة حسابك والعودة إلى شاشة تسجيل الدخول. سيبقى تقدمك المحفوظ في حسابك.':'Votre session sera fermée et vous retournerez à l’écran de connexion. Votre progression restera enregistrée.',
    'أنت تستخدم التطبيق كضيف. ستعود إلى شاشة الحساب ويمكنك تسجيل الدخول أو المتابعة كضيف مرة أخرى.':'Vous utilisez l’application en invité. Vous retournerez à l’écran du compte pour vous connecter ou continuer en invité.',
    'تأكيد تسجيل الخروج':'Confirmer la déconnexion','جارٍ تسجيل الخروج…':'Déconnexion…','تعذر تسجيل الخروج.':'Impossible de se déconnecter.','تم تسجيل الخروج.':'Déconnexion effectuée.',
    'سيتم حذف حسابك وكل تقدمك وإعداداتك من هذا الجهاز.':'Votre compte, votre progression et vos paramètres sur cet appareil seront supprimés.',
    'وسيُحذف حساب تسجيل الدخول نهائيًا من الخدمة.':'Votre compte de connexion sera également supprimé définitivement.','وسيتم مسح بيانات الضيف المحلية.':'Les données locales de l’invité seront effacées.','لا يمكن التراجع عن ذلك.':'Cette action est irréversible.','بعد الحذف سيعود التطبيق كأنك تفتحه لأول مرة.':'Après la suppression, l’application redémarrera comme lors de la première ouverture.',
    'أفهم أن الحذف نهائي':'Je comprends que la suppression est définitive','اكتب «حذف» للتأكيد':'Saisissez « حذف » pour confirmer','حذف نهائيًا':'Supprimer définitivement','جارٍ حذف الحساب…':'Suppression du compte…','نسخة احتياطية قبل الحذف':'Sauvegarder avant la suppression',
    'تصدير نسخة احتياطية JSON':'Exporter la sauvegarde JSON','استيراد نسخة احتياطية':'Importer une sauvegarde','إغلاق':'Fermer','إلغاء':'Annuler','حفظ':'Enregistrer','إدارة الحساب':'Gestion du compte',
    'خفيف':'Léger','عادي':'Normal','جاد':'Soutenu','مكثّف':'Intensif','5 دقائق':'5 minutes','10 دقائق':'10 minutes','20 دقيقة':'20 minutes','30 دقيقة':'30 minutes','تم تحديث هدفك اليومي.':'Objectif quotidien mis à jour.',
    'متابعة إعادة الضبط':'Continuer la réinitialisation','نعم، أعد ضبط التقدم':'Oui, réinitialiser la progression','لا توجد إشعارات جديدة.':'Aucune nouvelle notification.',
    'جارٍ تحميل المحتوى…':'Chargement du contenu…','تعذّر تحميل المحتوى. حاول إعادة تحميل الصفحة.':'Impossible de charger le contenu. Rechargez la page.','لم يتم العثور على هذا الدرس.':'Leçon introuvable.','لم يتم العثور على هذه الوحدة.':'Unité introuvable.','جارٍ تحميل القسم…':'Chargement de la section…',
    'ابدأ':'Commencer','التالي':'Suivant','السابق':'Précédent','تحقق':'Vérifier','إعادة المحاولة':'Réessayer','إنهاء':'Terminer','العودة':'Retour','رجوع':'Retour','بحث':'Rechercher','ابدأ التعلم':'Commencer à apprendre','متابعة التعلم':'Continuer','تقدمك':'Votre progression','المستوى':'Niveau','الدروس':'Leçons','درس':'Leçon','كلمات':'Mots','مراجعة':'Révision','تدريب':'Entraînement','استمع':'Écouter','تحدث':'Parler','القراءة':'Lecture','الكتابة':'Écriture','القواعد':'Grammaire','المفردات':'Vocabulaire','المحادثات':'Dialogues','الاستماع':'Compréhension orale','النطق':'Prononciation','الإنجازات':'Succès','المكافآت':'Récompenses','الملف الشخصي':'Profil','الحساب':'Compte','تسجيل الدخول':'Connexion','إنشاء حساب':'Créer un compte','البريد الإلكتروني':'E-mail','كلمة المرور':'Mot de passe','نسيت كلمة المرور؟':'Mot de passe oublié ?','المتابعة كضيف':'Continuer en invité','إرسال':'Envoyer','تم':'Terminé','ممتاز!':'Excellent !','صحيح':'Correct','حاول مرة أخرى':'Réessayez','لا توجد إشعارات جديدة.':'Aucune nouvelle notification.',
    "← الرئيسية": "← Accueil",
    "← العودة إلى التطبيق": "← Retour à l’application",
    "← العودة إلى الوحدات": "← Retour aux unités",
    "← رجوع إلى القصص": "← Retour aux histoires",
    "← خروج من الدرس": "← Quitter la leçon",
    "احفظ تقدمك وتابع التعلم من أجهزتك.": "Enregistrez votre progression et continuez à apprendre sur vos appareils.",
    "جارٍ التحقق من الجلسة…": "Vérification de la session…",
    "تم تسجيل الدخول": "Connecté",
    "كلمة المرور الجديدة": "Nouveau mot de passe",
    "حساب جديد": "Créer un compte",
    "أدخل بريدك الإلكتروني لنرسل إليك رابط إعادة تعيين كلمة المرور.": "Saisissez votre e-mail pour recevoir un lien de réinitialisation du mot de passe.",
    "حدث خطأ غير متوقع.": "Une erreur inattendue est survenue.",
    "المدرّس الذكي": "Tuteur IA",
    "يلزم إعداد Supabase قبل تفعيل المدرّس الذكي.": "Supabase doit être configuré pour activer le tuteur IA.",
    "سجّل الدخول من صفحة الحساب لاستخدام هذه الميزة.": "Connectez-vous depuis la page du compte pour utiliser cette fonctionnalité.",
    "مثال: اشرح لي الفرق بين Present Simple وPresent Continuous.": "Exemple : expliquez la différence entre le présent simple et le présent continu.",
    "يفكر المدرّس الذكي…": "Le tuteur IA réfléchit…",
    "اكتب سؤالك هنا…": "Écrivez votre question ici…",
    "إرسال السؤال": "Envoyer la question",
    "السؤال": "Question",
    "فهم المقروء": "Compréhension écrite",
    "أكمل الفراغ": "Compléter le blanc",
    "اختر الإجابة": "Choisir une réponse",
    "إجابة صحيحة! أحسنت": "Bonne réponse ! Bravo",
    "ليست الإجابة الصحيحة": "Ce n’est pas la bonne réponse",
    "الإجابة الصحيحة:": "Bonne réponse :",
    "تحقق من الإجابة": "Vérifier la réponse",
    "اكتمل الدرس": "Leçon terminée",
    "نتيجتك في التدريبات": "Votre résultat",
    "العودة إلى قائمة الدروس": "Retour à la liste des leçons",
    "تعذر تحميل خطوات هذا الدرس.": "Impossible de charger les étapes de cette leçon.",
    "المرحلة": "Étape",
    "تعلم الكلمات": "Apprendre les mots",
    "الجملة": "Phrase",
    "متابعة": "Continuer",
    "تمت القراءة": "Lu",
    "لا توجد كلمات مطابقة": "Aucun mot correspondant",
    "جرّب كلمة بحث أخرى.": "Essayez un autre terme.",
    "ابحث بالإنجليزية أو العربية…": "Rechercher en anglais ou en arabe…",
    "إزالة من المفضلة": "Retirer des favoris",
    "إضافة إلى المفضلة": "Ajouter aux favoris",
    "دروس مكتملة": "leçons terminées",
    "الرئيسية": "Accueil",
  },
  es: {
    'تعلَّم':'Aprender','انغمس':'Sumergirse','القصص':'Historias','تدرّب':'Practicar','أنا':'Perfil',
    'الإعدادات':'Ajustes','المتجر':'Tienda','الإشعارات':'Notificaciones','اسمك':'Tu nombre','إدارة الحساب':'Administrar cuenta','الهدف اليومي':'Objetivo diario','المقرر الرئيسي':'Curso principal','بريميوم':'Premium','اختيار اللغة':'Elegir idioma','تسجيل الخروج':'Cerrar sesión','حذف الحساب نهائيًا':'Eliminar cuenta definitivamente','تبديل المظهر':'Apariencia','إعادة ضبط التقدم':'Restablecer progreso',
    'متعلم Lingivo':'Estudiante de Lingivo','حساب ضيف · التقدم على هذا الجهاز فقط':'Cuenta de invitado · progreso guardado solo en este dispositivo','حساب ضيف · هذا الجهاز فقط':'Cuenta de invitado · solo este dispositivo','تعديل':'Editar','إغلاق':'Cerrar','حفظ':'Guardar','إلغاء':'Cancelar','اللغة':'Idioma','تغيير الاسم':'Cambiar nombre','الهدف اليومي:':'Objetivo diario:','إيقاع الدروس والاستماع:':'Ritmo de lecciones y escucha:','سرعة النطق:':'Velocidad de pronunciación:','الصوت: يعمل':'Sonido: activado','الصوت: متوقف':'Sonido: desactivado','تلقائي':'Automático','داكن':'Oscuro','فاتح':'Claro','حسب إعدادات الجهاز':'Según el dispositivo','مظهر مريح في الإضاءة المنخفضة':'Cómodo con poca luz','مظهر واضح ومشرق':'Apariencia clara y luminosa',
    'اختر لغة الواجهة المفضلة. سيُحفظ اختيارك على هذا الجهاز.':'Elige el idioma de la interfaz. Tu elección se guardará en este dispositivo.','تم حفظ اختيار اللغة.':'Idioma guardado.','العربية':'Árabe','الإنجليزية':'Inglés','الفرنسية':'Francés','الإسبانية':'Español','التركية':'Turco',
    'سيتم إنهاء جلسة حسابك والعودة إلى شاشة تسجيل الدخول. سيبقى تقدمك المحفوظ في حسابك.':'Se cerrará tu sesión y volverás a la pantalla de acceso. Tu progreso seguirá guardado en tu cuenta.',
    'أنت تستخدم التطبيق كضيف. ستعود إلى شاشة الحساب ويمكنك تسجيل الدخول أو المتابعة كضيف مرة أخرى.':'Estás usando la aplicación como invitado. Volverás a la pantalla de cuenta para iniciar sesión o continuar como invitado.',
    'تأكيد تسجيل الخروج':'Confirmar cierre de sesión','جارٍ تسجيل الخروج…':'Cerrando sesión…','تعذر تسجيل الخروج.':'No se pudo cerrar la sesión.','تم تسجيل الخروج.':'Sesión cerrada.',
    'سيتم حذف حسابك وكل تقدمك وإعداداتك من هذا الجهاز.':'Se eliminarán tu cuenta, progreso y ajustes de este dispositivo.',
    'وسيُحذف حساب تسجيل الدخول نهائيًا من الخدمة.':'Tu cuenta de acceso también se eliminará permanentemente.','وسيتم مسح بيانات الضيف المحلية.':'Se borrarán los datos locales de invitado.','لا يمكن التراجع عن ذلك.':'Esta acción no se puede deshacer.','بعد الحذف سيعود التطبيق كأنك تفتحه لأول مرة.':'Después de eliminarla, la aplicación se iniciará como si fuera la primera vez.',
    'أفهم أن الحذف نهائي':'Entiendo que la eliminación es permanente','اكتب «حذف» للتأكيد':'Escribe « حذف » para confirmar','حذف نهائيًا':'Eliminar definitivamente','جارٍ حذف الحساب…':'Eliminando cuenta…','نسخة احتياطية قبل الحذف':'Copia de seguridad antes de eliminar',
    'تصدير نسخة احتياطية JSON':'Exportar copia JSON','استيراد نسخة احتياطية':'Importar copia de seguridad','خفيف':'Ligero','عادي':'Normal','جاد':'Intensivo','مكثّف':'Muy intensivo','5 دقائق':'5 minutos','10 دقائق':'10 minutos','20 دقيقة':'20 minutos','30 دقيقة':'30 minutos','تم تحديث هدفك اليومي.':'Objetivo diario actualizado.',
    'متابعة إعادة الضبط':'Continuar restablecimiento','نعم، أعد ضبط التقدم':'Sí, restablecer progreso','لا توجد إشعارات جديدة.':'No hay notificaciones nuevas.',
    'جارٍ تحميل المحتوى…':'Cargando contenido…','تعذّر تحميل المحتوى. حاول إعادة تحميل الصفحة.':'No se pudo cargar el contenido. Recarga la página.','لم يتم العثور على هذا الدرس.':'No se encontró esta lección.','لم يتم العثور على هذه الوحدة.':'No se encontró esta unidad.','جارٍ تحميل القسم…':'Cargando sección…',
    'ابدأ':'Empezar','التالي':'Siguiente','السابق':'Anterior','تحقق':'Comprobar','إعادة المحاولة':'Reintentar','إنهاء':'Finalizar','العودة':'Volver','رجوع':'Atrás','بحث':'Buscar','ابدأ التعلم':'Empezar a aprender','متابعة التعلم':'Continuar aprendiendo','تقدمك':'Tu progreso','المستوى':'Nivel','الدروس':'Lecciones','درس':'Lección','كلمات':'Palabras','مراجعة':'Repaso','تدريب':'Práctica','استمع':'Escuchar','تحدث':'Hablar','القراءة':'Lectura','الكتابة':'Escritura','القواعد':'Gramática','المفردات':'Vocabulario','المحادثات':'Diálogos','الاستماع':'Comprensión auditiva','النطق':'Pronunciación','الإنجازات':'Logros','المكافآت':'Recompensas','الملف الشخصي':'Perfil','الحساب':'Cuenta','تسجيل الدخول':'Iniciar sesión','إنشاء حساب':'Crear cuenta','البريد الإلكتروني':'Correo electrónico','كلمة المرور':'Contraseña','نسيت كلمة المرور؟':'¿Olvidaste tu contraseña?','المتابعة كضيف':'Continuar como invitado','إرسال':'Enviar','تم':'Listo','ممتاز!':'¡Excelente!','صحيح':'Correcto','حاول مرة أخرى':'Inténtalo de nuevo',
    "← الرئيسية": "← Inicio",
    "← العودة إلى التطبيق": "← Volver a la aplicación",
    "← العودة إلى الوحدات": "← Volver a las unidades",
    "← رجوع إلى القصص": "← Volver a historias",
    "← خروج من الدرس": "← Salir de la lección",
    "احفظ تقدمك وتابع التعلم من أجهزتك.": "Guarda tu progreso y sigue aprendiendo en tus dispositivos.",
    "جارٍ التحقق من الجلسة…": "Verificando sesión…",
    "تم تسجيل الدخول": "Sesión iniciada",
    "كلمة المرور الجديدة": "Nueva contraseña",
    "حساب جديد": "Crear cuenta",
    "أدخل بريدك الإلكتروني لنرسل إليك رابط إعادة تعيين كلمة المرور.": "Introduce tu correo y te enviaremos un enlace para restablecer la contraseña.",
    "حدث خطأ غير متوقع.": "Se produjo un error inesperado.",
    "المدرّس الذكي": "Tutor inteligente",
    "يلزم إعداد Supabase قبل تفعيل المدرّس الذكي.": "Debes configurar Supabase para activar el tutor inteligente.",
    "سجّل الدخول من صفحة الحساب لاستخدام هذه الميزة.": "Inicia sesión desde la página de cuenta para usar esta función.",
    "مثال: اشرح لي الفرق بين Present Simple وPresent Continuous.": "Ejemplo: explica la diferencia entre Present Simple y Present Continuous.",
    "يفكر المدرّس الذكي…": "El tutor inteligente está pensando…",
    "اكتب سؤالك هنا…": "Escribe tu pregunta aquí…",
    "إرسال السؤال": "Enviar pregunta",
    "السؤال": "Pregunta",
    "فهم المقروء": "Comprensión lectora",
    "أكمل الفراغ": "Completa el espacio",
    "اختر الإجابة": "Elige una respuesta",
    "إجابة صحيحة! أحسنت": "¡Respuesta correcta! Bien hecho",
    "ليست الإجابة الصحيحة": "Esa no es la respuesta correcta",
    "الإجابة الصحيحة:": "Respuesta correcta:",
    "تحقق من الإجابة": "Comprobar respuesta",
    "اكتمل الدرس": "Lección completada",
    "نتيجتك في التدريبات": "Tu resultado",
    "العودة إلى قائمة الدروس": "Volver a la lista de lecciones",
    "تعذر تحميل خطوات هذا الدرس.": "No se pudieron cargar los pasos de esta lección.",
    "المرحلة": "Paso",
    "تعلم الكلمات": "Aprender palabras",
    "الجملة": "Frase",
    "متابعة": "Continuar",
    "تمت القراءة": "Leído",
    "لا توجد كلمات مطابقة": "No hay palabras coincidentes",
    "جرّب كلمة بحث أخرى.": "Prueba otro término de búsqueda.",
    "ابحث بالإنجليزية أو العربية…": "Busca en inglés o árabe…",
    "إزالة من المفضلة": "Quitar de favoritos",
    "إضافة إلى المفضلة": "Añadir a favoritos",
    "دروس مكتملة": "lecciones completadas",
    "الرئيسية": "Inicio",
  },
  tr: {
    'تعلَّم':'Öğren','انغمس':'Keşfet','القصص':'Hikâyeler','تدرّب':'Pratik yap','أنا':'Profil',
    'الإعدادات':'Ayarlar','المتجر':'Mağaza','الإشعارات':'Bildirimler','اسمك':'Adınız','إدارة الحساب':'Hesap yönetimi','الهدف اليومي':'Günlük hedef','المقرر الرئيسي':'Ana kurs','بريميوم':'Premium','اختيار اللغة':'Dil seçimi','تسجيل الخروج':'Çıkış yap','حذف الحساب نهائيًا':'Hesabı kalıcı olarak sil','تبديل المظهر':'Görünüm','إعادة ضبط التقدم':'İlerlemeyi sıfırla',
    'متعلم Lingivo':'Lingivo öğrencisi','حساب ضيف · التقدم على هذا الجهاز فقط':'Misafir hesabı · ilerleme yalnızca bu cihazda saklanır','حساب ضيف · هذا الجهاز فقط':'Misafir hesabı · yalnızca bu cihaz','تعديل':'Düzenle','إغلاق':'Kapat','حفظ':'Kaydet','إلغاء':'İptal','اللغة':'Dil','تغيير الاسم':'Adı değiştir','الهدف اليومي:':'Günlük hedef:','إيقاع الدروس والاستماع:':'Ders ve dinleme temposu:','سرعة النطق:':'Konuşma hızı:','الصوت: يعمل':'Ses: açık','الصوت: متوقف':'Ses: kapalı','تلقائي':'Otomatik','داكن':'Koyu','فاتح':'Açık','حسب إعدادات الجهاز':'Cihaz ayarlarına göre','مظهر مريح في الإضاءة المنخفضة':'Düşük ışıkta rahat görünüm','مظهر واضح ومشرق':'Aydınlık ve net görünüm',
    'اختر لغة الواجهة المفضلة. سيُحفظ اختيارك على هذا الجهاز.':'Tercih ettiğiniz arayüz dilini seçin. Seçiminiz bu cihaza kaydedilir.','تم حفظ اختيار اللغة.':'Dil tercihi kaydedildi.','العربية':'Arapça','الإنجليزية':'İngilizce','الفرنسية':'Fransızca','الإسبانية':'İspanyolca','التركية':'Türkçe',
    'سيتم إنهاء جلسة حسابك والعودة إلى شاشة تسجيل الدخول. سيبقى تقدمك المحفوظ في حسابك.':'Oturumunuz kapatılacak ve giriş ekranına döneceksiniz. Hesabınızdaki ilerlemeniz korunacaktır.',
    'أنت تستخدم التطبيق كضيف. ستعود إلى شاشة الحساب ويمكنك تسجيل الدخول أو المتابعة كضيف مرة أخرى.':'Uygulamayı misafir olarak kullanıyorsunuz. Giriş yapmak veya misafir olarak devam etmek için hesap ekranına döneceksiniz.',
    'تأكيد تسجيل الخروج':'Çıkışı onayla','جارٍ تسجيل الخروج…':'Çıkış yapılıyor…','تعذر تسجيل الخروج.':'Çıkış yapılamadı.','تم تسجيل الخروج.':'Oturum kapatıldı.',
    'سيتم حذف حسابك وكل تقدمك وإعداداتك من هذا الجهاز.':'Hesabınız, ilerlemeniz ve bu cihazdaki ayarlarınız silinecek.',
    'وسيُحذف حساب تسجيل الدخول نهائيًا من الخدمة.':'Giriş hesabınız da hizmetten kalıcı olarak silinecek.','وسيتم مسح بيانات الضيف المحلية.':'Yerel misafir verileri silinecek.','لا يمكن التراجع عن ذلك.':'Bu işlem geri alınamaz.','بعد الحذف سيعود التطبيق كأنك تفتحه لأول مرة.':'Silme işleminden sonra uygulama ilk kez açılıyormuş gibi başlayacak.',
    'أفهم أن الحذف نهائي':'Silme işleminin kalıcı olduğunu anlıyorum','اكتب «حذف» للتأكيد':'Onaylamak için « حذف » yazın','حذف نهائيًا':'Kalıcı olarak sil','جارٍ حذف الحساب…':'Hesap siliniyor…','نسخة احتياطية قبل الحذف':'Silmeden önce yedekle',
    'تصدير نسخة احتياطية JSON':'JSON yedeğini dışa aktar','استيراد نسخة احتياطية':'Yedeği içe aktar','خفيف':'Hafif','عادي':'Normal','جاد':'Düzenli','مكثّف':'Yoğun','5 دقائق':'5 dakika','10 دقائق':'10 dakika','20 دقيقة':'20 dakika','30 دقيقة':'30 dakika','تم تحديث هدفك اليومي.':'Günlük hedef güncellendi.',
    'متابعة إعادة الضبط':'Sıfırlamaya devam et','نعم، أعد ضبط التقدم':'Evet, ilerlemeyi sıfırla','لا توجد إشعارات جديدة.':'Yeni bildirim yok.',
    'جارٍ تحميل المحتوى…':'İçerik yükleniyor…','تعذّر تحميل المحتوى. حاول إعادة تحميل الصفحة.':'İçerik yüklenemedi. Sayfayı yenileyin.','لم يتم العثور على هذا الدرس.':'Ders bulunamadı.','لم يتم العثور على هذه الوحدة.':'Ünite bulunamadı.','جارٍ تحميل القسم…':'Bölüm yükleniyor…',
    'ابدأ':'Başla','التالي':'İleri','السابق':'Önceki','تحقق':'Kontrol et','إعادة المحاولة':'Tekrar dene','إنهاء':'Bitir','العودة':'Geri dön','رجوع':'Geri','بحث':'Ara','ابدأ التعلم':'Öğrenmeye başla','متابعة التعلم':'Öğrenmeye devam et','تقدمك':'İlerlemeniz','المستوى':'Seviye','الدروس':'Dersler','درس':'Ders','كلمات':'Kelimeler','مراجعة':'Tekrar','تدريب':'Alıştırma','استمع':'Dinle','تحدث':'Konuş','القراءة':'Okuma','الكتابة':'Yazma','القواعد':'Dil bilgisi','المفردات':'Kelime bilgisi','المحادثات':'Diyaloglar','الاستماع':'Dinleme','النطق':'Telaffuz','الإنجازات':'Başarılar','المكافآت':'Ödüller','الملف الشخصي':'Profil','الحساب':'Hesap','تسجيل الدخول':'Giriş yap','إنشاء حساب':'Hesap oluştur','البريد الإلكتروني':'E-posta','كلمة المرور':'Şifre','نسيت كلمة المرور؟':'Şifrenizi mi unuttunuz?','المتابعة كضيف':'Misafir olarak devam et','إرسال':'Gönder','تم':'Tamam','ممتاز!':'Harika!','صحيح':'Doğru','حاول مرة أخرى':'Tekrar deneyin',
    "← الرئيسية": "← Ana sayfa",
    "← العودة إلى التطبيق": "← Uygulamaya dön",
    "← العودة إلى الوحدات": "← Ünitelere dön",
    "← رجوع إلى القصص": "← Hikâyelere dön",
    "← خروج من الدرس": "← Dersten çık",
    "احفظ تقدمك وتابع التعلم من أجهزتك.": "İlerlemenizi kaydedin ve cihazlarınızda öğrenmeye devam edin.",
    "جارٍ التحقق من الجلسة…": "Oturum kontrol ediliyor…",
    "تم تسجيل الدخول": "Giriş yapıldı",
    "كلمة المرور الجديدة": "Yeni şifre",
    "حساب جديد": "Yeni hesap",
    "أدخل بريدك الإلكتروني لنرسل إليك رابط إعادة تعيين كلمة المرور.": "Şifre sıfırlama bağlantısı göndermemiz için e-posta adresinizi girin.",
    "حدث خطأ غير متوقع.": "Beklenmeyen bir hata oluştu.",
    "المدرّس الذكي": "Yapay zekâ öğretmeni",
    "يلزم إعداد Supabase قبل تفعيل المدرّس الذكي.": "Yapay zekâ öğretmenini etkinleştirmek için Supabase yapılandırılmalıdır.",
    "سجّل الدخول من صفحة الحساب لاستخدام هذه الميزة.": "Bu özelliği kullanmak için hesap sayfasından giriş yapın.",
    "مثال: اشرح لي الفرق بين Present Simple وPresent Continuous.": "Örnek: Present Simple ve Present Continuous arasındaki farkı açıkla.",
    "يفكر المدرّس الذكي…": "Yapay zekâ öğretmeni düşünüyor…",
    "اكتب سؤالك هنا…": "Sorunuzu buraya yazın…",
    "إرسال السؤال": "Soruyu gönder",
    "السؤال": "Soru",
    "فهم المقروء": "Okuduğunu anlama",
    "أكمل الفراغ": "Boşluğu doldur",
    "اختر الإجابة": "Bir yanıt seç",
    "إجابة صحيحة! أحسنت": "Doğru cevap! Aferin",
    "ليست الإجابة الصحيحة": "Bu doğru cevap değil",
    "الإجابة الصحيحة:": "Doğru cevap:",
    "تحقق من الإجابة": "Yanıtı kontrol et",
    "اكتمل الدرس": "Ders tamamlandı",
    "نتيجتك في التدريبات": "Alıştırma sonucunuz",
    "العودة إلى قائمة الدروس": "Ders listesine dön",
    "تعذر تحميل خطوات هذا الدرس.": "Ders adımları yüklenemedi.",
    "المرحلة": "Adım",
    "تعلم الكلمات": "Kelimeleri öğren",
    "الجملة": "Cümle",
    "متابعة": "Devam",
    "تمت القراءة": "Okundu",
    "لا توجد كلمات مطابقة": "Eşleşen kelime yok",
    "جرّب كلمة بحث أخرى.": "Başka bir arama deneyin.",
    "ابحث بالإنجليزية أو العربية…": "İngilizce veya Arapça ara…",
    "إزالة من المفضلة": "Favorilerden kaldır",
    "إضافة إلى المفضلة": "Favorilere ekle",
    "دروس مكتملة": "tamamlanan ders",
    "الرئيسية": "Ana sayfa",
  }
};

const localeKey = 'hx_lang';
const supported: LingivoLocale[] = ['ar', 'en', 'fr', 'es', 'tr'];
let observer: MutationObserver | null = null;
let activeLocale: LingivoLocale = 'ar';
const originalText = new WeakMap<Text, { source: string; rendered: string }>();
const originalAttributes = new WeakMap<Element, Map<string, { source: string; rendered: string }>>();

function normalize(value: string): string {
  return value.replace(/\\s+/g, ' ').trim();
}

function translate(value: string, locale: LingivoLocale): string {
  if (locale === 'ar') return value;
  const dictionary = catalogs[locale];
  const clean = normalize(value);
  if (dictionary[clean]) return value.replace(clean, dictionary[clean]);
  let result = value;
  const entries = Object.entries(dictionary).sort((a, b) => b[0].length - a[0].length);
  for (const [source, target] of entries) {
    if (source.length > 5 && result.includes(source)) result = result.split(source).join(target);
  }
  return result;
}

function translateElement(element: Element, locale: LingivoLocale): void {
  for (const attribute of ['placeholder', 'title', 'aria-label', 'alt']) {
    const value = element.getAttribute(attribute);
    if (!value) continue;
    const translated = translate(value, locale);
    if (translated !== value) element.setAttribute(attribute, translated);
  }
}

function translateSubtree(root: Node, locale: LingivoLocale): void {
  if (root.nodeType === Node.TEXT_NODE) {
    const parent = root.parentElement;
    if (!parent || parent.closest('script,style,textarea,input,[contenteditable="true"],[data-no-translate]')) return;
    const value = root.nodeValue ?? '';
    if (!value.trim()) return;
    const translated = translate(value, locale);
    if (translated !== value) root.nodeValue = translated;
    return;
  }
  if (root instanceof Element) {
    if (root.closest('script,style,textarea,input,[contenteditable="true"],[data-no-translate]')) return;
    translateElement(root, locale);
  }
  root.childNodes.forEach((child) => translateSubtree(child, locale));
}

function applyLocale(locale: LingivoLocale): void {
  activeLocale = locale;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dataset.locale = locale;
  if (document.body) translateSubtree(document.body, locale);
}

export function getLingivoLocale(): LingivoLocale {
  const saved = localStorage.getItem(localeKey);
  return supported.includes(saved as LingivoLocale) ? saved as LingivoLocale : 'ar';
}

export function setLingivoLocale(locale: LingivoLocale): void {
  if (!supported.includes(locale)) return;
  localStorage.setItem(localeKey, locale);
  applyLocale(locale);
  window.dispatchEvent(new CustomEvent('lingivo:language-changed', { detail: { language: locale } }));
}

export function initializeLingivoI18n(): void {
  if (typeof document === 'undefined' || observer) return;
  applyLocale(getLingivoLocale());
  observer = new MutationObserver((records) => {
    if (activeLocale === 'ar') return;
    for (const record of records) {
      if (record.type === 'characterData') translateSubtree(record.target, activeLocale);
      record.addedNodes.forEach((node) => translateSubtree(node, activeLocale));
      if (record.type === 'attributes' && record.target instanceof Element) translateElement(record.target, activeLocale);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'] });
  window.addEventListener('lingivo:language-changed', (event) => {
    const locale = (event as CustomEvent<{ language?: string }>).detail?.language;
    if (supported.includes(locale as LingivoLocale)) applyLocale(locale as LingivoLocale);
  });
}
