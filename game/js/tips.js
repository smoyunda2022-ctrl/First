/* Bölüm geçişlerinde gösterilen kısa sağlık bilgileri.
   Genel bilgilendirme amaçlıdır, tıbbi tavsiye yerine geçmez. */
(function (root) {
  'use strict';
  const TIPS = [
    // Hijyen ve korunma
    { c: 'Hijyen', i: '🧼', t: 'Ellerini sabun ve suyla en az 20 saniye yıka. Parmak aralarını ve tırnak diplerini unutma.' },
    { c: 'Hijyen', i: '🤧', t: 'Öksürürken ya da hapşırırken ağzını dirseğinin içiyle veya mendille kapat.' },
    { c: 'Hijyen', i: '🔪', t: 'Çiğ et ve sebze için ayrı kesme tahtası kullan. Böylece mikropların bulaşmasını azaltırsın.' },
    { c: 'Hijyen', i: '🍲', t: 'Pişmiş yemeği oda sıcaklığında 2 saatten fazla bekletme, buzdolabına kaldır.' },
    { c: 'Hijyen', i: '🦷', t: 'Dişlerini günde iki kez florürlü macunla fırçala.' },
    { c: 'Korunma', i: '💉', t: 'Aşı takvimini takip et. Yetişkinlerin de yapması gereken aşılar olabilir, aile hekimine sor.' },
    { c: 'Korunma', i: '🧴', t: 'Güneşe çıkarken en az 30 faktörlü koruyucu sür ve yaklaşık 2 saatte bir yenile.' },
    { c: 'Korunma', i: '🚗', t: 'Emniyet kemeri ve kask, kazalarda ağır yaralanma riskini belirgin biçimde azaltır.' },
    { c: 'Korunma', i: '👩‍⚕️', t: 'Yüksek tansiyon çoğu zaman belirti vermez. Tansiyonunu düzenli ölçtür.' },
    { c: 'Korunma', i: '🚭', t: 'Sigarayı bırakmanın her yaşta faydası vardır. Destek için ALO 171 hattını arayabilirsin.' },
    { c: 'Korunma', i: '🔥', t: 'Soba ve şofben bakımını yaptır. Karbonmonoksit kokusuzdur ve öldürücü olabilir.' },

    // Beslenme
    { c: 'Beslenme', i: '🥗', t: 'Dünya Sağlık Örgütü günde en az 400 gram sebze ve meyve yemeyi önerir.' },
    { c: 'Beslenme', i: '🧂', t: 'Yetişkinler için önerilen tuz miktarı günde 5 gramdan azdır, bu yaklaşık bir çay kaşığıdır.' },
    { c: 'Beslenme', i: '🍬', t: 'Serbest şekeri (eklenen şeker, bal, meyve suyu) günlük enerjinin yüzde 10’unun altında tut. Yüzde 5’in altı daha da iyidir.' },
    { c: 'Beslenme', i: '🌾', t: 'Tam tahıllar, baklagiller ve sebzeler lif sağlar, sindirime yardımcı olur.' },
    { c: 'Beslenme', i: '💧', t: 'Gün içinde düzenli su iç. İhtiyaç yaşa, havaya ve hareketine göre değişir.' },
    { c: 'Beslenme', i: '🐟', t: 'Haftada bir iki kez balık yemek, kalp dostu yağlar almanın kolay bir yoludur.' },
    { c: 'Beslenme', i: '🍟', t: 'Paketli gıdaların etiketini oku. Trans yağ, tuz ve şeker miktarına bak.' },

    // Hareket ve uyku
    { c: 'Hareket', i: '🚶', t: 'Yetişkinler haftada en az 150 dakika orta tempolu hareket etmeli. Günde 30 dakikalık yürüyüş işe yarar.' },
    { c: 'Hareket', i: '🧒', t: 'Çocuk ve gençler için önerilen hareket süresi günde ortalama 60 dakikadır.' },
    { c: 'Hareket', i: '💺', t: 'Uzun süre oturuyorsan arada kalk, birkaç dakika yürü ve gerin.' },
    { c: 'Hareket', i: '🏋️', t: 'Haftada en az iki gün kas güçlendirici egzersiz, kemik ve kas sağlığını destekler.' },
    { c: 'Uyku', i: '😴', t: 'Yetişkinlerin çoğu için gecede en az 7 saat uyku önerilir.' },
    { c: 'Uyku', i: '📵', t: 'Yatmadan önce ekranı bırakmak uykuya geçmeyi kolaylaştırabilir.' },
    { c: 'Uyku', i: '⏰', t: 'Her gün aynı saatte yatıp kalkmak uyku düzenini güçlendirir.' },
    { c: 'Göz', i: '👀', t: '20-20-20 kuralı: Her 20 dakikada bir, 20 saniye boyunca yaklaşık 6 metre uzağa bak.' },

    // İlaç güvenliği
    { c: 'İlaç', i: '💊', t: 'Antibiyotikler virüslere etki etmez. Grip ve soğuk algınlığında doktor önermeden kullanma.' },
    { c: 'İlaç', i: '📋', t: 'Reçeteli ilacını, iyi hissetsen bile doktoruna danışmadan bırakma.' },
    { c: 'İlaç', i: '🔒', t: 'İlaçları çocukların ulaşamayacağı, serin ve kuru bir yerde sakla.' },
    { c: 'İlaç', i: '📅', t: 'Son kullanma tarihi geçmiş ilaçları kullanma.' },
    { c: 'İlaç', i: '🚫', t: 'Başkasına yazılmış ilacı kullanma. Aynı belirti farklı bir hastalıktan kaynaklanabilir.' },
    { c: 'İlaç', i: '🗣️', t: 'Kullandığın tüm ilaç ve bitkisel ürünleri doktoruna ve eczacına söyle, etkileşebilirler.' },

    // İlk yardım ve acil
    { c: 'Acil', i: '🚑', t: 'Türkiye’de acil sağlık yardımı için 112’yi ara. Adresini ve durumu sakince anlat.' },
    { c: 'Acil', i: '❤️', t: 'Göğüste baskı, kola ya da çeneye yayılan ağrı, nefes darlığı ve soğuk terleme varsa hemen 112’yi ara.' },
    { c: 'Acil', i: '🧠', t: 'Yüzde kayma, kolda güçsüzlük, konuşma bozukluğu inme belirtisi olabilir. Vakit kaybetmeden 112’yi ara.' },
    { c: 'Acil', i: '☎️', t: 'Zehirlenme şüphesinde Ulusal Zehir Danışma Merkezi’ni 114’ten arayabilirsin. Durum ağırsa 112.' },
    { c: 'İlk Yardım', i: '🔥', t: 'Yanığı yaklaşık 20 dakika akan serin suyla soğut. Buz, yoğurt veya diş macunu sürme. Büyük yanıkta 112’yi ara.' },
    { c: 'İlk Yardım', i: '🩹', t: 'Kanayan yaraya temiz bir bezle bastır. Ciddi kanamada hemen 112’yi ara.' },
    { c: 'İlk Yardım', i: '💓', t: 'Bilinci kapalı ve normal nefes almayan birini görürsen hemen 112’yi ara; görevli seni telefonda yönlendirir. İlk yardım kursu hayat kurtarır.' },
    { c: 'İlk Yardım', i: '🐕', t: 'Hayvan ısırığında yarayı 15 dakika sabun ve suyla yıka, hemen sağlık kuruluşuna git.' },
    { c: 'İlk Yardım', i: '🕷️', t: 'Vücuduna kene tutunduysa ezme, üzerine bir şey sürme. En kısa sürede bir sağlık kuruluşunda çıkarttır.' },
    { c: 'İlk Yardım', i: '🌡️', t: 'Sıcak çarpmasında kişiyi serin yere al, vücudunu soğut ve 112’yi ara.' },
    { c: 'İlk Yardım', i: '😵', t: 'Bayılan kişi kısa sürede kendine gelmezse ya da nefesi normal değilse hemen 112’yi ara.' },
    { c: 'İlk Yardım', i: '🆘', t: 'Boğulan kişi öksüremiyor ve konuşamıyorsa hemen 112’yi ara. Ne yapılacağını bir ilk yardım kursunda öğrenebilirsin.' },
    { c: 'Korunma', i: '🦟', t: 'Doğada açık renkli, uzun kıyafet giy. Dönüşte vücudunu kene açısından kontrol et.' },
    { c: 'Korunma', i: '🥵', t: 'Sıcak havalarda en sıcak saatlerde güneşten uzak dur, susamayı beklemeden su iç.' },
    { c: 'Beslenme', i: '🥛', t: 'Süt, yoğurt ve peynir kalsiyum sağlar. Kemik sağlığı için hareketle birlikte önemlidir.' },
    { c: 'Beslenme', i: '🍳', t: 'Kahvaltıda protein ve lif almak öğlene kadar tok kalmana yardımcı olur.' },
    { c: 'Göz', i: '🕶️', t: 'Güneş gözlüğü alırken UV korumalı olmasına dikkat et.' },
    { c: 'Biliyor muydun?', i: '🧠', t: 'Beyin vücut ağırlığının yaklaşık yüzde 2’si kadardır ama enerjinin yaklaşık beşte birini kullanır.' },

    // Bebek, ruh sağlığı, kronik
    { c: 'Bebek', i: '🍼', t: 'Dünya Sağlık Örgütü, bebeklerin ilk 6 ay yalnızca anne sütüyle beslenmesini önerir.' },
    { c: 'Bebek', i: '👶', t: 'Bebekleri sırtüstü, düz ve boş bir yatakta uyutmak beşik ölümü riskini azaltır.' },
    { c: 'Ruh Sağlığı', i: '🧘', t: 'Stresli anlarda yavaş ve derin nefes almak bedeni sakinleştirmeye yardımcı olur.' },
    { c: 'Ruh Sağlığı', i: '💬', t: 'İki haftadan uzun süren mutsuzlukta bir uzmandan ya da güvendiğin bir yetişkinden destek al. Kendine zarar verme düşüncen varsa hemen 112’yi ara.' },
    { c: 'Ruh Sağlığı', i: '🤝', t: 'Sevdiklerinle vakit geçirmek ruh sağlığını korur. Bugün birine halini hatırını sor.' },
    { c: 'Kronik', i: '💉', t: 'Çok su içme, sık idrara çıkma ve açıklanamayan kilo kaybı diyabet belirtisi olabilir, doktora görün.' },
    { c: 'Kronik', i: '🎗️', t: 'Yaşına uygun kanser taramalarını aile hekimine sor. Erken tanı hayat kurtarır.' },

    // Biliyor muydun
    { c: 'Biliyor muydun?', i: '❤️', t: 'Yetişkin bir insanın kalbi günde yaklaşık 100 bin kez atar.' },
    { c: 'Biliyor muydun?', i: '🦴', t: 'Yetişkin insan vücudunda 206 kemik bulunur.' },
    { c: 'Biliyor muydun?', i: '💉', t: 'Yetişkin bir insanın vücudunda ortalama 5 litre kan dolaşır.' },
    { c: 'Biliyor muydun?', i: '👩‍⚕️', t: 'Florence Nightingale modern hemşireliğin kurucusu sayılır. Doğum günü 12 Mayıs, Dünya Hemşireler Günü’dür.' },
    { c: 'Biliyor muydun?', i: '👩‍⚕️', t: 'Türkiye’de 14 Mart, Tıp Bayramı olarak kutlanır.' },
    { c: 'Biliyor muydun?', i: '🌬️', t: 'Dinlenirken bir yetişkin dakikada yaklaşık 12 ila 20 kez nefes alır.' },
    { c: 'Biliyor muydun?', i: '🧬', t: 'Deri, insan vücudunun en büyük organıdır.' },

    // 400 bölüm için ek bilgiler (genel, herkese uygun bilgiler)
    { c: 'Hijyen', i: '🚿', t: 'Eve gelince ve yemekten önce ellerini yıkamak birçok mikrobun bulaşmasını önler.' },
    { c: 'Hijyen', i: '📱', t: 'Telefonunu ara ara temizle. Gün içinde en çok dokunduğumuz eşyalardan biridir.' },
    { c: 'Hijyen', i: '🍎', t: 'Meyve ve sebzeleri yemeden önce bol suyla iyice yıka.' },
    { c: 'Hijyen', i: '🧽', t: 'Mutfak süngerlerini ve bezlerini sık değiştir, nemli kaldıklarında mikrop üretebilirler.' },
    { c: 'Hijyen', i: '🦷', t: 'Diş fırçanı yaklaşık üç ayda bir ya da kılları açıldığında değiştir.' },
    { c: 'Hijyen', i: '🧴', t: 'Su ve sabun yoksa alkol bazlı el antiseptiği iyi bir yedektir.' },
    { c: 'Diş', i: '😁', t: 'Diş ipi, fırçanın ulaşamadığı diş aralarını temizler.' },
    { c: 'Diş', i: '🍭', t: 'Şekerli yiyecekleri sık sık atıştırmak yerine öğünlerle birlikte tüketmek dişleri korur.' },
    { c: 'Diş', i: '📅', t: 'Yılda en az bir kez diş hekimi kontrolüne gitmek sorunları erken yakalar.' },
    { c: 'Göz', i: '💡', t: 'Kitap okurken ve ekrana bakarken ortamın iyi aydınlatılmış olmasına dikkat et.' },
    { c: 'Göz', i: '👓', t: 'Çocukların görme kontrolü okula başlamadan önce yaptırılmalıdır.' },
    { c: 'Göz', i: '🥕', t: 'Renkli sebze ve meyveler göz sağlığını destekleyen vitaminler içerir.' },
    { c: 'Göz', i: '😉', t: 'Ekrana uzun süre bakarken göz kırpma sayımız azalır. Ara verip gözlerini dinlendir.' },
    { c: 'Kulak', i: '🎧', t: 'Kulaklıkla müzik dinlerken sesi orta seviyede tut ve ara ver.' },
    { c: 'Kulak', i: '👂', t: 'Kulak çubuğunu kulak kanalının içine sokma. Kulak kendini büyük ölçüde temizler.' },
    { c: 'Beslenme', i: '🥣', t: 'Tabağının yarısını sebze ve meyveyle doldurmak dengeli beslenmenin kolay bir yoludur.' },
    { c: 'Beslenme', i: '🌱', t: 'Mercimek, nohut ve fasulye hem protein hem lif kaynağıdır.' },
    { c: 'Beslenme', i: '🥤', t: 'Şekerli içecekler yerine su, ayran ya da şekersiz içecekleri tercih et.' },
    { c: 'Beslenme', i: '🍽️', t: 'Yavaş yemek ve iyi çiğnemek tokluk hissinin oluşmasına zaman tanır.' },
    { c: 'Beslenme', i: '🥜', t: 'Alerjin yoksa, bir avuç çiğ kuruyemiş, cips yerine daha besleyici bir atıştırmalıktır.' },
    { c: 'Beslenme', i: '🍊', t: 'Mevsiminde yetişen meyve ve sebzeler hem lezzetli hem besleyicidir.' },
    { c: 'Beslenme', i: '🍞', t: 'Beyaz ekmek yerine tam buğday ya da tam tahıllı ekmek daha fazla lif içerir.' },
    { c: 'Beslenme', i: '🧃', t: 'Meyve suyu yerine meyvenin kendisini yemek daha fazla lif almanı sağlar.' },
    { c: 'Beslenme', i: '🥚', t: 'Yumurta, süt ürünleri, et ve baklagiller büyüme için gerekli proteini sağlar.' },
    { c: 'Hareket', i: '🚲', t: 'Bisiklete binmek kalbi, kasları ve dengeyi birlikte çalıştırır. Kaskını unutma.' },
    { c: 'Hareket', i: '🏢', t: 'Asansör yerine merdiven kullanmak günlük hareketini kolayca artırır.' },
    { c: 'Hareket', i: '🤸', t: 'Esneme hareketleri kasları rahatlatır ve hareket kabiliyetini korur.' },
    { c: 'Hareket', i: '⚽', t: 'Arkadaşlarla oynanan oyunlar hem hareket hem de keyifli bir sosyal zamandır.' },
    { c: 'Hareket', i: '🏊', t: 'Yüzme eklemleri yormadan tüm vücudu çalıştıran bir egzersizdir.' },
    { c: 'Hareket', i: '🧍', t: 'Dik durmak ve ekranı göz hizasında tutmak boyun ve sırt ağrılarını azaltabilir.' },
    { c: 'Hareket', i: '🔥', t: 'Egzersize ısınarak başla, soğuyarak bitir. Bu, sakatlanma riskini azaltır.' },
    { c: 'Uyku', i: '🌙', t: 'Serin, karanlık ve sessiz bir oda daha kaliteli uyku sağlar.' },
    { c: 'Uyku', i: '☕', t: 'Akşam saatlerinde çay, kahve ve kola gibi kafeinli içecekleri azaltmak uykuya yardımcı olur.' },
    { c: 'Uyku', i: '🧒', t: 'Okul çağındaki çocukların gece genellikle 9 ila 12 saat uykuya ihtiyacı vardır.' },
    { c: 'Uyku', i: '🛌', t: 'Yatağı yalnızca uyumak için kullanmak beynin yatağı uykuyla eşleştirmesine yardım eder.' },
    { c: 'Ruh Sağlığı', i: '📓', t: 'Gün sonunda iyi giden üç şeyi yazmak olumlu duyguları güçlendirebilir.' },
    { c: 'Ruh Sağlığı', i: '🌳', t: 'Doğada vakit geçirmek stresi azaltmaya yardımcı olur.' },
    { c: 'Ruh Sağlığı', i: '🎨', t: 'Resim, müzik, el işi gibi hobiler zihni dinlendirir.' },
    { c: 'Ruh Sağlığı', i: '😊', t: 'Duygularını güvendiğin biriyle paylaşmak yükünü hafifletir.' },
    { c: 'Ruh Sağlığı', i: '📴', t: 'Gün içinde ekransız molalar vermek zihni dinlendirir.' },
    { c: 'Kalp', i: '❤️', t: 'Düzenli hareket, dengeli beslenme ve sigarasız yaşam kalp sağlığının temelidir.' },
    { c: 'Kalp', i: '🧂', t: 'Tuzu azaltmak tansiyonu korumanın en kolay yollarından biridir. Yemeği tatmadan tuzlama.' },
    { c: 'Güvenlik', i: '🚸', t: 'Karşıdan karşıya geçerken yaya geçidini kullan, önce sola, sonra sağa, sonra tekrar sola bak.' },
    { c: 'Güvenlik', i: '🛹', t: 'Bisiklet, kaykay ve paten için kask takmak başını korur.' },
    { c: 'Güvenlik', i: '🏊', t: 'Denizde ve havuzda yalnızca cankurtaranın olduğu yerlerde yüz.' },
    { c: 'Güvenlik', i: '🧯', t: 'Evdeki yangın tüpünün yerini ve nasıl kullanıldığını öğren.' },
    { c: 'Güvenlik', i: '🧹', t: 'Temizlik ürünlerini birbirine karıştırma, zehirli gaz çıkabilir.' },
    { c: 'Güvenlik', i: '🎒', t: 'Evde bir deprem çantası hazırla: su, el feneri, düdük, ilk yardım malzemesi.' },
    { c: 'Güvenlik', i: '🏠', t: 'Depremde çök, kapan, tutun. Ailecek toplanma noktanızı önceden belirleyin.' },
    { c: 'Korunma', i: '🌞', t: 'Güneşin en yakıcı olduğu öğle saatlerinde gölgede kalmaya çalış, şapka tak.' },
    { c: 'Korunma', i: '😷', t: 'Hasta olduğunda evde dinlenmek hem iyileşmeni hızlandırır hem de başkalarını korur.' },
    { c: 'Korunma', i: '🧥', t: 'Soğuk havalarda kat kat giyinmek vücut ısısını korumaya yardımcı olur.' },
    { c: 'Korunma', i: '🤕', t: 'Küçük sıyrıkları temiz suyla yıka ve temiz bir bantla kapat.' },
    { c: 'Çevre', i: '♻️', t: 'Atıkları ayrı toplamak ve geri dönüştürmek yaşadığımız çevreyi korur.' },
    { c: 'Çevre', i: '🌬️', t: 'Evini her gün birkaç dakika havalandır, temiz hava içeri girsin.' },
    { c: 'Çevre', i: '🚰', t: 'Musluğu açık bırakma. Su değerli bir kaynaktır.' },
    { c: 'Kan Bağışı', i: '🅰️', t: 'Sağlıklı yetişkinler kan bağışıyla hayat kurtarabilir. Şartları kan merkezine sorabilirsin.' },
    { c: 'Biliyor muydun?', i: '👃', t: 'İnsan burnu binlerce farklı kokuyu ayırt edebilir.' },
    { c: 'Biliyor muydun?', i: '👅', t: 'Dilimiz tatlı, tuzlu, ekşi, acı ve umami tatlarını algılar.' },
    { c: 'Biliyor muydun?', i: '💪', t: 'İnsan vücudunda 600’den fazla kas vardır.' },
    { c: 'Biliyor muydun?', i: '👁️', t: 'Göz bebeği karanlıkta büyür, aydınlıkta küçülür. Böylece gözüne giren ışık ayarlanır.' },
    { c: 'Biliyor muydun?', i: '🦴', t: 'Bebekler yaklaşık 300 kemikle doğar. Bazı kemikler büyürken birleşir.' },
    { c: 'Biliyor muydun?', i: '💧', t: 'Vücudumuzun yarısından fazlası sudur.' },
    { c: 'Biliyor muydun?', i: '🧠', t: 'Uyurken beyin gün içinde öğrendiklerini düzenler.' },
    { c: 'Biliyor muydun?', i: '🦶', t: 'Ayaklarımızda toplam 52 kemik bulunur, bu vücuttaki kemiklerin yaklaşık dörtte biridir.' },
    { c: 'Biliyor muydun?', i: '💓', t: 'Kalp kendi elektrik sistemine sahiptir, her atışı bu sistem başlatır.' },
    { c: 'Biliyor muydun?', i: '🔬', t: 'Mikroskobun gelişmesi, bakterilerin keşfedilmesini sağladı.' },
    { c: 'Biliyor muydun?', i: '💉', t: 'Aşılar, bağışıklık sistemine mikrobu tanımayı önceden öğretir.' },
    { c: 'Biliyor muydun?', i: '⚕️', t: 'Türkiye’de 7-13 Nisan, Sağlık Haftası olarak kutlanır.' }
  ];

  const DISCLAIMER = 'Genel bilgilendirme amaçlıdır, doktor tavsiyesi yerine geçmez.';

  /* Aynı bilgiyi art arda göstermemek için karışık sıra üretir */
  function tipAt(index, seed) {
    const order = TIPS.map((_, i) => i);
    let s = (seed >>> 0) || 7;
    for (let i = order.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    return TIPS[order[((index % order.length) + order.length) % order.length]];
  }

  const api = { TIPS, DISCLAIMER, tipAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KumTips = api;
})(typeof window !== 'undefined' ? window : globalThis);
