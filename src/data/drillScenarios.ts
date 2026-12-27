export interface DrillScenario {
  id: string;
  titleEn: string;
  titleHi: string;
  stopSigns: Array<'Money' | 'Hurry' | 'Secrecy' | 'Authority' | 'Links'>;
  points: number;
  situationEn: string;
  situationHi: string;
  options: Array<{
    labelEn: string;
    labelHi: string;
    isCorrect: boolean;
    feedbackEn: string;
    feedbackHi: string;
  }>;
}

export const FIVE_STOP_SIGNS = [
  {
    key: 'Money' as const,
    en: 'Money',
    hi: 'पैसा (Money)',
    descEn: 'Unexpected demand for money, fee, deposit, OTP, or PIN.',
    descHi: 'पैसे, फीस, सुरक्षा जमा, OTP या PIN की अचानक मांग।',
  },
  {
    key: 'Hurry' as const,
    en: 'Hurry',
    hi: 'जल्दबाजी (Hurry)',
    descEn: 'Artificial panic: "Do it in 10 minutes or you will be arrested/blocked."',
    descHi: 'घबराहट पैदा करना: "अभी करें वरना खाता बंद या गिरफ्तारी होगी।"',
  },
  {
    key: 'Secrecy' as const,
    en: 'Secrecy',
    hi: 'गोपनीयता (Secrecy)',
    descEn: '"Do not tell your family, stay on the video call."',
    descHi: '"परिवार को किसी को मत बताना, वीडियो कॉल पर बने रहें।"',
  },
  {
    key: 'Authority' as const,
    en: 'Authority',
    hi: 'अधिकारी का डर (Authority)',
    descEn: 'Pretending to be Police, CBI, Customs, RBI, or Bank official.',
    descHi: 'पुलिस, CBI, कस्टम्स, RBI या बैंक अधिकारी होने का नाटक।',
  },
  {
    key: 'Links' as const,
    en: 'Links',
    hi: 'लिंक / QR (Links)',
    descEn: 'Unknown links, short URLs, APKs, or QR codes to "receive" money.',
    descHi: 'अनजान लिंक, संदिग्ध ऐप या "पैसे पाने" के लिए QR कोड।',
  },
];

export const DRILL_SCENARIOS: DrillScenario[] = [
  {
    id: 'digital-arrest',
    titleEn: '1. Digital Arrest Video Call',
    titleHi: '1. डिजिटल अरेस्ट वीडियो कॉल',
    stopSigns: ['Authority', 'Hurry', 'Secrecy', 'Money'],
    points: 20,
    situationEn:
      'A caller on video wearing a uniform claims your Aadhaar was used in a parcel with illegal items. They say you are under "Digital Arrest", must not disconnect or tell your family, and must transfer savings to an "RBI verification account".',
    situationHi:
      'वीडियो कॉल पर वर्दी पहने एक व्यक्ति कहता है कि आपके आधार से अवैध पार्सल मिला है। वह कहता है कि आप "डिजिटल अरेस्ट" में हैं, कॉल न काटें, परिवार को न बताएं और जांच के लिए "RBI सुरक्षित खाते" में पैसे भेजें।',
    options: [
      {
        labelEn: 'Stay on the call and transfer money to prove innocence',
        labelHi: 'बेगुनाही साबित करने के लिए कॉल पर रहकर पैसे भेज दें',
        isCorrect: false,
        feedbackEn: 'Incorrect. "Digital Arrest" does not exist in Indian law, and real agencies never ask for verification transfers.',
        feedbackHi: 'गलत। कानून में "डिजिटल अरेस्ट" जैसा कुछ नहीं होता और असली एजेंसियां कभी जांच के नाम पर पैसे नहीं मांगतीं।',
      },
      {
        labelEn: 'Hang up immediately, do not pay, and call a trusted family member or 1930',
        labelHi: 'तुरंत कॉल काटें, पैसे न भेजें और परिवार या 1930 पर बात करें',
        isCorrect: true,
        feedbackEn: 'Correct! Disconnecting breaks their panic script. Real police never interrogate or demand money over video calls.',
        feedbackHi: 'सही! कॉल काटने से ठग का दबाव खत्म हो जाता है। असली पुलिस कभी वीडियो कॉल पर पैसे नहीं मांगती।',
      },
      {
        labelEn: 'Share your bank balance screenshot so they verify quickly',
        labelHi: 'जल्दी जांच के लिए बैंक बैलेंस का स्क्रीनशॉट भेज दें',
        isCorrect: false,
        feedbackEn: 'Incorrect. Sharing financial details helps scammers demand the exact amount you hold.',
        feedbackHi: 'गलत। बैंक बैलेंस बताने से ठगों को पता चल जाता है कि आपसे कितने पैसे ठगे जा सकते हैं।',
      },
    ],
  },
  {
    id: 'fake-kyc',
    titleEn: '2. Fake Bank KYC Suspension',
    titleHi: '2. नकली बैंक KYC बंद होने का संदेश',
    stopSigns: ['Hurry', 'Links', 'Money'],
    points: 15,
    situationEn:
      'You receive an SMS: "Dear customer, your bank KYC expires tonight. Update now at [fictional-bank-kyc.example] or your account will be frozen."',
    situationHi:
      'आपको SMS आता है: "प्रिय ग्राहक, आपका बैंक KYC आज रात समाप्त हो रहा है। खाता बंद होने से बचाने के लिए [fictional-bank-kyc.example] पर अपडेट करें।"',
    options: [
      {
        labelEn: 'Tap the SMS link and enter your netbanking password and OTP',
        labelHi: 'SMS के लिंक पर जाकर नेटबैंकिंग पासवर्ड और OTP डालें',
        isCorrect: false,
        feedbackEn: 'Incorrect. Phishing links steal passwords and OTPs immediately.',
        feedbackHi: 'गलत। फिशिंग लिंक तुरंत आपका पासवर्ड और OTP चुरा लेते हैं।',
      },
      {
        labelEn: 'Ignore the link and check inside your official bank app or visit the branch',
        labelHi: 'लिंक को अनदेखा करें और आधिकारिक बैंक ऐप या शाखा में जाकर जांचें',
        isCorrect: true,
        feedbackEn: 'Correct! Always verify KYC alerts inside your official bank app or by calling the official number on your card.',
        feedbackHi: 'सही! KYC की जानकारी हमेशा अपने आधिकारिक बैंक ऐप या बैंक शाखा से ही जांचें।',
      },
    ],
  },
  {
    id: 'investment-group',
    titleEn: '3. VIP Stock Investment Group',
    titleHi: '3. VIP शेयर निवेश व्हाट्सएप ग्रुप',
    stopSigns: ['Money', 'Hurry', 'Links'],
    points: 15,
    situationEn:
      'You are added to a messaging group where "mentors" show screenshots of 300% weekly returns and urge you to install a special trading app from [fictional-trade.example] before today’s slot closes.',
    situationHi:
      'आपको एक ग्रुप में जोड़ा जाता है जहां लोग हर हफ्ते 300% मुनाफे के स्क्रीनशॉट दिखाते हैं और आज स्लॉट बंद होने से पहले [fictional-trade.example] से एक खास ऐप इंस्टॉल करने को कहते हैं।',
    options: [
      {
        labelEn: 'Invest a small amount first to test the high returns',
        labelHi: 'मुनाफा देखने के लिए पहले थोड़े पैसे लगाकर देखें',
        isCorrect: false,
        feedbackEn: 'Incorrect. Scammers often show fake profit numbers or allow one tiny withdrawal to lure huge deposits later.',
        feedbackHi: 'गलत। ठग नकली मुनाफा दिखाकर या शुरुआत में छोटे पैसे लौटाकर बाद में बड़ी रकम ठग लेते हैं।',
      },
      {
        labelEn: 'Exit and block the group; never trust guaranteed returns or unknown apps',
        labelHi: 'ग्रुप तुरंत छोड़ें और ब्लॉक करें; गारंटीड मुनाफे और अनजान ऐप पर भरोसा न करें',
        isCorrect: true,
        feedbackEn: 'Correct! Guaranteed sky-high returns and unverified APK trading apps are hallmarks of investment scams.',
        feedbackHi: 'सही! बहुत ज्यादा और गारंटीड मुनाफे का वादा करने वाले अनजान ऐप हमेशा धोखाधड़ी होते हैं।',
      },
    ],
  },
  {
    id: 'fake-job-offer',
    titleEn: '4. Work-From-Home Task & Job Scam',
    titleHi: '4. घर बैठे नौकरी / टास्क स्कैम',
    stopSigns: ['Money', 'Hurry'],
    points: 15,
    situationEn:
      'A message offers ₹3,000/day for liking videos online. After paying you ₹150 once, they ask you to pay ₹5,000 for a "VIP merchant task" to unlock ₹18,000.',
    situationHi:
      'एक संदेश में वीडियो लाइक करके रोज़ ₹3,000 कमाने का ऑफर मिलता है। पहले ₹150 देने के बाद अब ₹18,000 निकालने के लिए ₹5,000 जमा करने को कहा जाता है।',
    options: [
      {
        labelEn: 'Pay ₹5,000 because you already received ₹150 earlier',
        labelHi: '₹5,000 दे दें क्योंकि पहले ₹150 मिल चुके हैं',
        isCorrect: false,
        feedbackEn: 'Incorrect. Paying ₹150 was bait. Every subsequent "unlock fee" gets larger and your money gets trapped.',
        feedbackHi: 'गलत। पहले ₹150 सिर्फ लालच था। इसके बाद हर बार बड़ा जमा मांगा जाता है और पैसा फंस जाता है।',
      },
      {
        labelEn: 'Stop immediately; real jobs never ask you to pay money to earn salary',
        labelHi: 'तुरंत रुकें; असली नौकरी में पैसे कमाने के लिए पैसे जमा नहीं करने पड़ते',
        isCorrect: true,
        feedbackEn: 'Correct! Never pay registration, security, or "prepaid task" fees for a job.',
        feedbackHi: 'सही! नौकरी या काम के नाम पर कभी भी पैसे जमा न करें।',
      },
    ],
  },
  {
    id: 'lottery-scam',
    titleEn: '5. Surprise Lottery / Prize Winner',
    titleHi: '5. अचानक लॉटरी / इनाम जीतने का दावा',
    stopSigns: ['Money', 'Hurry', 'Authority'],
    points: 15,
    situationEn:
      'Someone calls claiming you won ₹25 Lakh in a lucky draw you never entered. They ask for ₹4,500 as "GST and processing fee" to release the prize.',
    situationHi:
      'कोई कॉल करके कहता है कि आपने बिना हिस्सा लिए ₹25 लाख की लॉटरी जीत ली है, और इनाम पाने के लिए ₹4,500 "GST और प्रोसेसिंग फीस" भेजने को कहता है।',
    options: [
      {
        labelEn: 'Refuse and hang up; you cannot win a lottery you never entered',
        labelHi: 'मना करें और कॉल काट दें; बिना खेले कोई लॉटरी नहीं जीत सकता',
        isCorrect: true,
        feedbackEn: 'Correct! Legitimate prizes never require advance GST or processing fees via UPI.',
        feedbackHi: 'सही! असली इनाम के लिए पहले से UPI के जरिए फीस या टैक्स नहीं मांगा जाता।',
      },
      {
        labelEn: 'Send ₹4,500 since ₹25 Lakh is a huge amount',
        labelHi: '₹25 लाख बहुत बड़ी रकम है, इसलिए ₹4,500 भेज दें',
        isCorrect: false,
        feedbackEn: 'Incorrect. After ₹4,500, scammers invent endless new fees until you run out of money.',
        feedbackHi: 'गलत। ₹4,500 भेजने के बाद ठग नए-नए टैक्स और फीस के बहाने से और पैसे मांगते रहेंगे।',
      },
    ],
  },
  {
    id: 'parcel-scam',
    titleEn: '6. Customs / Courier Parcel Seized',
    titleHi: '6. कस्टम्स / कूरियर पार्सल जब्त होने का डर',
    stopSigns: ['Authority', 'Hurry', 'Secrecy', 'Money'],
    points: 20,
    situationEn:
      'An automated call claims your international courier parcel was seized with illegal passports and connects you to a "customs officer" demanding your Aadhaar and a penalty transfer.',
    situationHi:
      'एक कॉल में कहा जाता है कि आपका विदेशी कूरियर पार्सल अवैध पासपोर्ट के साथ पकड़ा गया है और एक "कस्टम्स अधिकारी" आधार नंबर और जुर्माना मांगता है।',
    options: [
      {
        labelEn: 'Give your Aadhaar details and pay the fine to avoid court',
        labelHi: 'कोर्ट से बचने के लिए आधार जानकारी और जुर्माना दे दें',
        isCorrect: false,
        feedbackEn: 'Incorrect. This is a scripted fear tactic using random phone numbers.',
        feedbackHi: 'गलत। यह डराने की एक सोची-समझी चाल है।',
      },
      {
        labelEn: 'Disconnect immediately; check real courier tracking on the official site if expecting a parcel',
        labelHi: 'तुरंत कॉल काटें; यदि सच में कोई पार्सल आना है तो आधिकारिक वेबसाइट पर जांचें',
        isCorrect: true,
        feedbackEn: 'Correct! Never trust unsolicited calls about seized parcels or pay fines over phone/UPI.',
        feedbackHi: 'सही! अनजान कॉल पर पार्सल जब्त होने की बात मानकर कभी जुर्माना न दें।',
      },
    ],
  },
  {
    id: 'relative-trouble',
    titleEn: '7. Relative in Emergency (Voice Clone / Spoof)',
    titleHi: '7. मुसीबत में रिश्तेदार (नकली आवाज / नंबर)',
    stopSigns: ['Hurry', 'Money', 'Secrecy'],
    points: 20,
    situationEn:
      'Someone calls from an unknown number sounding like your nephew, crying that he had an accident and needs ₹25,000 sent immediately to a stranger’s UPI ID—and begs you not to tell his parents yet.',
    situationHi:
      'अपरिचित नंबर से एक व्यक्ति आपके भतीजे जैसी आवाज में रोते हुए कहता है कि उसका एक्सीडेंट हो गया है, तुरंत किसी अनजान UPI आईडी पर ₹25,000 भेजें और माता-पिता को अभी न बताएं।',
    options: [
      {
        labelEn: 'Hang up and call your nephew on his own independently saved number (and use Family Safe Word)',
        labelHi: 'कॉल काटें और भतीजे के पुराने सेव नंबर पर कॉल करें (तथा Family Safe Word पूछें)',
        isCorrect: true,
        feedbackEn: 'Correct! AI voice cloning can mimic relatives. Calling the real saved number and checking your Family Safe Word keeps you safe.',
        feedbackHi: 'सही! AI से किसी की आवाज की नकल की जा सकती है। हमेशा असली सेव नंबर पर कॉल करें और Family Safe Word से पुष्टि करें।',
      },
      {
        labelEn: 'Pay quickly because the voice sounded panicked and real',
        labelHi: 'आवाज असली और घबराई हुई लग रही थी, इसलिए तुरंत पैसे भेज दें',
        isCorrect: false,
        feedbackEn: 'Incorrect. Panic + secrecy + unknown UPI ID is a classic impersonation trap.',
        feedbackHi: 'गलत। घबराहट, बात छुपाना और अनजान UPI आईडी नकली रिश्तेदार ठगी के स्पष्ट संकेत हैं।',
      },
    ],
  },
  {
    id: 'refund-qr',
    titleEn: '8. Marketplace / Refund QR Code Scam',
    titleHi: '8. रिफंड / खरीदारी QR कोड स्कैम',
    stopSigns: ['Links', 'Money', 'Hurry'],
    points: 20,
    situationEn:
      'A buyer for your old sofa sends a QR code on chat and says: "Scan this QR code and enter your UPI PIN to receive your ₹8,000 advance payment."',
    situationHi:
      'आपका पुराना सोफा खरीदने वाला व्यक्ति चैट पर QR कोड भेजकर कहता है: "₹8,000 एडवांस पाने के लिए इस QR को स्कैन करें और अपना UPI PIN डालें।"',
    options: [
      {
        labelEn: 'Scan the QR and enter your UPI PIN to accept ₹8,000',
        labelHi: '₹8,000 पाने के लिए QR स्कैन करके UPI PIN डाल दें',
        isCorrect: false,
        feedbackEn: 'Incorrect! Entering your UPI PIN after scanning a QR ALWAYS sends money OUT of your account—it never brings money IN.',
        feedbackHi: 'गलत! QR स्कैन करके UPI PIN डालने से पैसा हमेशा आपके खाते से कटता है, आता नहीं है।',
      },
      {
        labelEn: 'Refuse; receiving money NEVER requires scanning a QR or entering a UPI PIN',
        labelHi: 'मना कर दें; पैसे पाने के लिए कभी QR स्कैन या UPI PIN नहीं डालना पड़ता',
        isCorrect: true,
        feedbackEn: 'Correct! Share only your UPI ID or mobile number to receive money—never scan a QR or type your PIN.',
        feedbackHi: 'सही! पैसे पाने के लिए कभी QR स्कैन नहीं करना होता और न ही UPI PIN डालना होता है।',
      },
    ],
  },
];
