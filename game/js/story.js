/* Hikâye katmanı: Başhemşire Nur her servisi tanıtır, her bölüm bir hastanın vakasıdır.
   Metinler oyun içi kurgudur; tıbbi tavsiye, teşhis ya da tedavi içermez. */
(function (root) {
  'use strict';

  const NURSE = { name: 'Başhemşire Nur', icon: '👩‍⚕️' };
  const CHIEF = { name: 'Başhekim Dr. Kaya', icon: '👨‍⚕️' };

  /* Her dünya: Nur'un tanıtımı ve o servise gelen hastaların [şikâyet, teşekkür] çiftleri */
  const WORLDS = [
    { intro: 'Hoş geldin doktor! Ben Başhemşire Nur. İlk günün Poliklinik’te; hastaları sırayla alacağız, telaş yok.',
      cases: [['Halsizlik ve yorgunluk', 'Kendimi yeniden enerjik hissediyorum!'], ['Rutin kontrol', 'Her şey yolundaymış, içim rahatladı.'], ['Boğaz ağrısı', 'Sesim geri geldi, teşekkürler!'], ['Baş ağrısı', 'Başım hafifledi, sağ olun doktor.'], ['Hafif ateş', 'Ateşim düştü, eve dönüyorum!']] },
    { intro: 'Acil Servis’e hoş geldin! Burada her saniye değerli ama panik yok; sakin eller hayat kurtarır.',
      cases: [['Bisikletten düşme', 'Dizim iyileşti, kaskım beni korumuş!'], ['Nefes darlığı', 'Rahat nefes alıyorum, çok teşekkürler!'], ['Arı sokması', 'Şişlik indi, dikkatli olacağım.'], ['Elde kesik', 'Pansumanım tertemiz, sağ olun!'], ['Yüksek ateş', 'Ateşim kontrol altında, minnettarım.']] },
    { intro: 'Eczane’deyiz. Doğru ilaç, doğru doz, doğru hasta: eczacımızın altın kuralı.',
      cases: [['Reçete danışması', 'İlaçlarımı nasıl kullanacağımı öğrendim.'], ['İlaç saatlerini karıştırıyor', 'İlaç çizelgem sayesinde hiç unutmuyorum!'], ['Alerji sorusu', 'Hangi ilaca dikkat edeceğimi biliyorum artık.'], ['Vitamin merakı', 'Önce doktoruma soracağım, söz!'], ['Son kullanma tarihi', 'Eski ilaçları doğru yere teslim ettim.']] },
    { intro: 'Laboratuvar! Gözle görülmeyeni burada görürüz. Tüpleri dikkatli taşı, sonuçlar emanet.',
      cases: [['Kan tahlili', 'Sonuçlarım güzel çıktı, oh be!'], ['Kontrol testi', 'Değerlerim düzelmiş, çok sevindim.'], ['Boğaz kültürü', 'Mikrop yokmuş, rahatladım!'], ['Kan şekeri ölçümü', 'Şekerim dengede, yürüyüşe devam!'], ['Vitamin düzeyi', 'Beslenmeme dikkat edeceğim.']] },
    { intro: 'Pediatri’ye hoş geldin! Minik hastalarımız cesurdur ama gülümseme en iyi ilaçtır.',
      cases: [['Kulak ağrısı', 'Doktor amca/teyze, artık acımıyor!'], ['Aşı günü', 'Hiç ağlamadım, çıkartmamı aldım!'], ['Öksürük', 'Okula dönebilirim, yaşasın!'], ['Karın ağrısı', 'Karnım geçti, oyun oynayabilirim!'], ['Boy-kilo kontrolü', 'Çok büyümüşüm, harika!']] },
    { intro: 'Ameliyathane… Burada her şey steril, her adım planlı. Ekip olarak çalışırız.',
      cases: [['Apandisit', 'Ameliyatım çok iyi geçti, teşekkürler ekip!'], ['Diz ameliyatı', 'Yeniden adım atabiliyorum!'], ['Fıtık', 'Ağrım kalmadı, minnettarım.'], ['Katarakt', 'Dünyayı yeniden net görüyorum!'], ['Bademcik', 'Dondurma yemeye hazırım!']] },
    { intro: 'Kardiyoloji’deyiz. Kalp yorulmadan çalışan bir kahramandır; ona iyi bakalım.',
      cases: [['Çarpıntı', 'Kalbim sakinledi, teşekkürler!'], ['Tansiyon kontrolü', 'Tuzu azalttım, tansiyonum dengede.'], ['Efor testi', 'Merdivenleri koşarak çıkıyorum!'], ['Kolesterol', 'Sağlıklı beslenmeye başladım.'], ['Göğüste sıkışma', 'Erken geldim, iyi ki gelmişim!']] },
    { intro: 'Diş Kliniği! Güzel bir gülüşün sırrı: günde iki kez fırça ve düzenli kontrol.',
      cases: [['Diş ağrısı', 'Ağrım geçti, gülümseyebiliyorum!'], ['Diş taşı temizliği', 'Dişlerim pırıl pırıl!'], ['Dolgu', 'Artık rahatça yemek yiyorum.'], ['Diş eti kanaması', 'Fırçalamayı öğrendim, teşekkürler!'], ['Süt dişi kontrolü', 'Diş perisini bekliyorum!']] },
    { intro: 'Göz Kliniği’ndeyiz. Ekrandan arada başını kaldır, uzağa bakmayı unutma!',
      cases: [['Bulanık görme', 'Yeni gözlüğümle her şey net!'], ['Göz kuruluğu', 'Gözlerim artık yanmıyor.'], ['Göz kontrolü', 'Gözlerim sağlıklıymış, sevindim.'], ['Göz kızarıklığı', 'Kızarıklık geçti, teşekkürler!'], ['Uzağı görememe', 'Tahtayı rahatça görüyorum!']] },
    { intro: 'Kulak Burun Boğaz servisi. Duymak, koklamak, konuşmak… Hepsi burada emanet.',
      cases: [['Kulak tıkanması', 'Kuşları yeniden duyuyorum!'], ['Burun tıkanıklığı', 'Burnumdan rahat nefes alıyorum.'], ['Ses kısıklığı', 'Konserime yetiştim!'], ['Sinüzit', 'Yüzümdeki baskı geçti.'], ['Horlama', 'Ailem nihayet rahat uyuyor!']] },
    { intro: 'Ortopedi’ye hoş geldin. Kemikler sağlam, adımlar güçlü olsun!',
      cases: [['Bilek burkulması', 'Yeniden koşabiliyorum!'], ['Bel ağrısı', 'Doğru oturmayı öğrendim.'], ['Kırık kontrolü', 'Alçım çıktı, kolum iyileşti!'], ['Diz ağrısı', 'Merdivenler artık korkutmuyor.'], ['Omuz ağrısı', 'Kolumu rahatça kaldırıyorum.']] },
    { intro: 'Fizik Tedavi’deyiz. Sabır ve düzenli egzersiz: iyileşmenin iki anahtarı.',
      cases: [['Ameliyat sonrası egzersiz', 'Adım adım güçleniyorum!'], ['Boyun tutulması', 'Başımı rahatça çevirebiliyorum.'], ['Denge sorunu', 'Artık daha emin yürüyorum.'], ['Spor yaralanması', 'Sahalara dönüyorum!'], ['El güçsüzlüğü', 'Kalemimi sıkıca tutabiliyorum.']] },
    { intro: 'Radyoloji! Röntgen, ultrason, MR… Vücudun içine kesmeden bakarız.',
      cases: [['Akciğer filmi', 'Ciğerlerim tertemizmiş!'], ['Kemik röntgeni', 'Kırık yokmuş, oh!'], ['Ultrason', 'Her şey yerli yerinde.'], ['MR çekimi', 'Makine sesine alıştım, sonuç güzel!'], ['Kontrol çekimi', 'İyileşme tam yolunda.']] },
    { intro: 'Kadın Doğum servisi. Burada her gün yeni bir hayat dünyaya merhaba der.',
      cases: [['Gebelik kontrolü', 'Bebeğimin kalp sesini duydum!'], ['Ultrason günü', 'Elleri ne kadar minik!'], ['Doğum', 'Kucağımda sağlıklı bir bebek var!'], ['Doğum sonrası kontrol', 'Kendimi çok iyi hissediyorum.'], ['Emzirme desteği', 'Bebeğim mışıl mışıl uyuyor.']] },
    { intro: 'Yenidoğan ünitesi. Sessiz ol, minikler uyuyor. Sıcaklık ve sevgi her şeydir.',
      cases: [['Sarılık takibi', 'Bebeğimin rengi pembeleşti!'], ['Erken doğum takibi', 'Her gün biraz daha güçleniyor.'], ['Topuk kanı testi', 'Sonuçlar temiz, çok mutluyuz!'], ['Kilo takibi', 'Bebeğim kilo almaya başladı!'], ['Taburcu günü', 'Evimize gidiyoruz, teşekkürler!']] },
    { intro: 'Beslenme ve Diyet bölümü. Tabağın yarısı sebze, gerisi dengede!',
      cases: [['Sağlıklı beslenme', 'Renkli tabaklar yapmayı öğrendim!'], ['Şeker azaltma', 'Tatlıyı meyveyle değiştirdim.'], ['Su içmeyi unutma', 'Su şişem hep yanımda!'], ['Kahvaltı alışkanlığı', 'Güne enerjik başlıyorum.'], ['Tuz azaltma', 'Yemeklerin tadını baharatla buldum.']] },
    { intro: 'Dermatoloji! Cilt vücudumuzun en büyük organı; güneşe karşı koruyalım.',
      cases: [['Güneş yanığı', 'Artık güneş kremimi unutmuyorum!'], ['Kaşıntı', 'Kaşıntım geçti, rahatladım.'], ['Sivilce', 'Cildim duruldu, teşekkürler!'], ['Ben kontrolü', 'Benlerim zararsızmış, sevindim.'], ['Egzama', 'Cildim yumuşacık oldu.']] },
    { intro: 'Nöroloji servisi. Beyin, vücudun orkestra şefidir; ona iyi davranalım.',
      cases: [['Migren', 'Atak sıklığım çok azaldı!'], ['Baş dönmesi', 'Dünya artık dönmüyor!'], ['Uyuşma', 'Elim yeniden normal.'], ['Unutkanlık', 'Hafıza oyunlarıyla zihnim zinde.'], ['Uyku sonrası yorgunluk', 'Sabahları dinç uyanıyorum.']] },
    { intro: 'Göğüs Hastalıkları. Derin bir nefes al… İşte burada o nefesi koruyoruz.',
      cases: [['Astım kontrolü', 'Nefesim açıldı, spora döndüm!'], ['Uzun süren öksürük', 'Öksürüğüm geçti, sağ olun.'], ['Sigarayı bırakma', 'Bıraktım ve merdivenleri rahat çıkıyorum!'], ['Bronşit', 'Göğsüm rahatladı.'], ['Solunum testi', 'Ciğerlerim güçlüymüş!']] },
    { intro: 'Yoğun Bakım. Burada cihazlar hiç uyumaz, biz de dikkatimizi hiç kaybetmeyiz.',
      cases: [['Yakın takip', 'Servise çıkıyorum, inanamıyorum!'], ['Solunum desteği', 'Kendi başıma nefes alıyorum!'], ['Ameliyat sonrası bakım', 'Her geçen gün daha iyiyim.'], ['Monitör takibi', 'Değerlerim normale döndü.'], ['Uzun tedavi', 'Bu ekibe hayatımı borçluyum.']] },
    { intro: 'Kan Merkezi. Bir ünite kan, birinin yarınıdır. Bağışçılarımız kahramandır!',
      cases: [['İlk kan bağışı', 'Biraz korktum ama gurur duyuyorum!'], ['Düzenli bağışçı', 'Yine buradayım, gelecek ay da gelirim!'], ['Kan grubu testi', 'Kan grubumu öğrendim.'], ['Demir eksikliği', 'Halsizliğim geçti.'], ['Bağış sonrası dinlenme', 'Meyve suyum içildi, hazırım!']] },
    { intro: 'Aşı Merkezi. Küçük bir dokunuş, büyük bir koruma!',
      cases: [['Çocukluk aşısı', 'Kocaman yara bandım var!'], ['Grip aşısı', 'Bu kış hasta olmayacağım.'], ['Yetişkin aşısı', 'Aşı kartımı güncelledim.'], ['Seyahat öncesi aşı', 'Yolculuğa hazırım!'], ['Aşı takvimi', 'Takvimi buzdolabına astım.']] },
    { intro: 'Hijyen birimi. Temiz eller, temiz hastane: enfeksiyona karşı ilk kalkan.',
      cases: [['El yıkama eğitimi', '20 saniye boyunca şarkı söylüyorum!'], ['Mutfak hijyeni', 'Kesme tahtalarımı ayırdım.'], ['Diş fırçası değişimi', 'Yeni fırçam pırıl pırıl!'], ['Maske kullanımı', 'Öksürürken dirseğimi kullanıyorum.'], ['Yara temizliği', 'Yaram temiz kaldı, iyileşti.']] },
    { intro: 'Spor Hekimliği. Hareket et, ama ısınmayı ve suyu unutma!',
      cases: [['Spor öncesi kontrol', 'Maraton için hazırım!'], ['Kas çekmesi', 'Isınmadan koşmayacağım artık.'], ['Ayak bileği bandı', 'Sahaya geri döndüm!'], ['Kondisyon testi', 'Formum harika!'], ['Sporcu beslenmesi', 'Enerjim tükenmiyor.']] },
    { intro: 'Ruh Sağlığı servisi. Ruhun da en az bedenin kadar özeni hak ediyor.',
      cases: [['Sınav kaygısı', 'Nefes egzersizleriyle sakinim.'], ['Uyku düzeni', 'Ekranı erken bırakıyorum.'], ['Yalnızlık', 'Arkadaşlarımla yeniden buluşuyorum.'], ['Stres', 'Kendime zaman ayırmayı öğrendim.'], ['Moral bozukluğu', 'Destek almak iyi geldi.']] },
    { intro: 'Uyku Kliniği. İyi bir gece uykusu, ertesi günün en güçlü ilacıdır.',
      cases: [['Uykusuzluk', 'Sonunda deliksiz uyudum!'], ['Gece uyanmaları', 'Sabaha kadar uyuyorum.'], ['Horlama', 'Eşim artık teşekkür ediyor!'], ['Uyku testi', 'Sonuçlar güzel, kafam rahat.'], ['Gündüz uykululuğu', 'Gün boyu dinçim.']] },
    { intro: 'Diyabet Okulu. Şekeri dengede tutmak bir takım işidir; sen de takımdasın!',
      cases: [['Şeker ölçümü eğitimi', 'Kendi ölçümümü yapabiliyorum!'], ['Beslenme planı', 'Tabağımı dengeli hazırlıyorum.'], ['Yürüyüş alışkanlığı', 'Her akşam 30 dakika yürüyorum.'], ['Ayak bakımı', 'Ayaklarımı her gün kontrol ediyorum.'], ['Düzenli kontrol', 'Değerlerim çok iyi!']] },
    { intro: 'Böbrek ve Üroloji. Böbrekler sessiz çalışır; bol su onlara iyi gelir.',
      cases: [['Böbrek taşı', 'Ağrım geçti, bol su içiyorum!'], ['Diyaliz günü', 'Kendimi bugün daha iyi hissediyorum.'], ['İdrar yolu enfeksiyonu', 'Rahatladım, teşekkürler.'], ['Böbrek kontrolü', 'Böbreklerim sağlıklıymış.'], ['Tansiyon takibi', 'Böbreklerim için tuzu azalttım.']] },
    { intro: 'Sindirim Sistemi. Yediğimiz her şey burada uzun bir yolculuğa çıkar.',
      cases: [['Mide yanması', 'Akşam yemeğini erkene aldım, geçti!'], ['Kabızlık', 'Lifli besinler harika!'], ['Karın şişkinliği', 'Yavaş yemeyi öğrendim.'], ['Gıda zehirlenmesi', 'Yemekleri bekletmeyeceğim artık.'], ['Endoskopi', 'Korktuğum gibi değilmiş!']] },
    { intro: 'Yaşlı Bakımı. Büyüklerimiz bilgeliğin kaynağı; onlara sabır ve sevgiyle bakarız.',
      cases: [['Düşme riski', 'Evime tutunma barı taktırdık.'], ['İlaç düzeni', 'Haftalık kutum sayesinde karıştırmıyorum.'], ['Eklem ağrısı', 'Torunlarımla parka gidebiliyorum!'], ['İşitme kaybı', 'Cihazımla torunumu duyuyorum!'], ['Unutkanlık', 'Bulmaca çözmek bana iyi geliyor.']] },
    { intro: 'Evde Bakım ekibi. Bazen hastane, hastanın kapısına gider.',
      cases: [['Pansuman ziyareti', 'Evimde bakım çok rahat!'], ['Yatağa bağlı hasta', 'Ekip her hafta yanımda.'], ['İlaç takibi', 'Hemşire hanım her şeyi anlattı.'], ['Tansiyon ölçümü', 'Evde ölçmeyi öğrendim.'], ['Fizik tedavi evde', 'Salonumda yürüyebiliyorum!']] },
    { intro: '112 Saha Ekibi! Siren, telsiz, hız… ama önce güvenlik. Hazır mısın?',
      cases: [['Trafik kazası', 'Ekip dakikalar içinde geldi!'], ['Evde bayılma', 'Komşum 112’yi aradı, iyi ki!'], ['Sıcak çarpması', 'Gölgede su içmeyi unutmayacağım.'], ['Dağ yürüyüşü yaralanması', 'Ekip beni güvenle taşıdı.'], ['Nefes darlığı', 'Ambulansta rahatladım.']] },
    { intro: 'Afet ve Kurtarma. Hazırlıklı olmak korkuyu azaltır; birlikte güçlüyüz.',
      cases: [['Deprem tatbikatı', 'Çök-kapan-tutun’u öğrendim!'], ['Sel sonrası kontrol', 'Temiz suya ulaştık, teşekkürler.'], ['Afet çantası', 'Çantamız kapının yanında hazır.'], ['Enkaz sonrası bakım', 'Kurtarma ekibine minnettarım.'], ['Toplanma alanı', 'Ailemle buluşma noktamızı biliyoruz.']] },
    { intro: 'Hastane Mutfağı. Şifa bazen bir kâse sıcak çorbadadır.',
      cases: [['Özel diyet menüsü', 'Yemekler hem lezzetli hem uygun!'], ['İştahsızlık', 'Çorbanızla iştahım açıldı.'], ['Alerjiye uygun menü', 'Etiketler sayesinde gönül rahatlığıyla yedim.'], ['Diyabet menüsü', 'Tatlı bile vardı, şekersiz!'], ['Çocuk menüsü', 'Sebzeli yüz çizen tabak harikaydı!']] },
    { intro: 'Halk Sağlığı. Tek tek hastaları değil, tüm mahalleyi iyileştiririz.',
      cases: [['Okul taraması', 'Tüm sınıf kontrolden geçti!'], ['Temiz su kampanyası', 'Mahallemizin suyu güvende.'], ['Sigarasız alan', 'Parkımız artık dumansız!'], ['Bisiklet yolu', 'İşe pedal çevirerek gidiyorum.'], ['Sağlık eğitimi', 'Öğrendiklerimi aileme anlattım.']] },
    { intro: 'Tıp Fakültesi. Bugün öğrenciler, yarın meslektaşlarımız! Onlara iyi örnek olalım.',
      cases: [['İlk ders', 'Anatomi kitabım kocaman!'], ['Laboratuvar dersi', 'Mikroskopta hücre gördüm!'], ['Temel yaşam desteği eğitimi', 'Mankende doğru ritmi yakaladım!'], ['Staj günü', 'Hocamdan çok şey öğrendim.'], ['Beyaz önlük töreni', 'Önlüğümü gururla giydim!']] },
    { intro: 'Anatomi Müzesi. 206 kemik, 600’den fazla kas… Vücut gerçek bir mucize!',
      cases: [['Okul gezisi', 'İskelet maketi çok etkileyiciydi!'], ['Kalp modeli', 'Kalbin dört odası olduğunu öğrendim.'], ['Beyin modeli', 'Beynin bölümlerini ezberledim!'], ['Göz modeli', 'Gözün kamera gibi çalıştığını bilmiyordum.'], ['Akciğer modeli', 'Nefes almak meğer ne harikaymış.']] },
    { intro: 'Tıbbi Teknoloji. Robotlar, sensörler, yapay zekâ… ama kalbi olan hep insan.',
      cases: [['Cihaz bakımı', 'Monitörler pırıl pırıl çalışıyor!'], ['Akıllı saat takibi', 'Adımlarımı sayıyorum!'], ['Uzaktan görüşme', 'Doktorumla evden konuştum.'], ['Robotik cerrahi', 'Küçük bir izle iyileştim!'], ['Protez ayar', 'Yeni kolumla bardağı tutabiliyorum!']] },
    { intro: 'Sağlıklı Yaşam Parkı. Hastaneden çıkınca da sağlık devam eder!',
      cases: [['Sabah yürüyüşü', 'Günün en güzel 30 dakikası!'], ['Açık hava sporu', 'Parkta yeni arkadaşlar edindim.'], ['Esneme egzersizi', 'Bel ağrım unutuldu!'], ['Bisiklet turu', 'Ailecek pedal çeviriyoruz!'], ['Doğa yürüyüşü', 'Kene kontrolünü de unutmadım!']] },
    { intro: 'Başhekimlik. Son durak! Tüm servisleri sen ayağa kaldırdın; şimdi en zor vakalar seni bekliyor.',
      cases: [['Hastane denetimi', 'Her servis kusursuz çalışıyor!'], ['Zor vaka konseyi', 'Ekip olarak çözdük!'], ['Yeni servis açılışı', 'Kurdele kesildi, hayırlı olsun!'], ['Mezuniyet konuşması', 'Öğrencilerin gözleri parlıyordu.'], ['Şifa töreni', 'Bütün hastane seni alkışlıyor!']] }
  ];

  const NAMES_F = ['Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Emine', 'Hatice', 'Merve', 'Esra', 'Selin', 'Deniz', 'Derya', 'Gül', 'Sevgi', 'Nermin', 'Filiz', 'Ece', 'Aslı', 'Damla', 'İpek', 'Nazlı'];
  const NAMES_M = ['Mehmet', 'Mustafa', 'Ahmet', 'Ali', 'Hasan', 'Hüseyin', 'İbrahim', 'Murat', 'Emre', 'Can', 'Burak', 'Kerem', 'Yusuf', 'Osman', 'Kemal', 'Cem', 'Onur', 'Eren', 'Selim', 'Tarık'];
  const CHILD_WORLDS = new Set([4, 14]); /* Pediatri, Yenidoğan */

  function hash(n) { let h = (n + 1) * 2654435761 >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; }

  /* Bölümün hastası: aynı bölüm her zaman aynı hasta */
  function patient(idx) {
    const w = Math.floor(idx / 10), world = WORLDS[w % WORLDS.length], h = hash(idx);
    const female = h % 2 === 0, names = female ? NAMES_F : NAMES_M;
    const name = names[(h >>> 3) % names.length];
    let age = CHILD_WORLDS.has(w) ? 1 + (h >>> 7) % 11 : 16 + (h >>> 7) % 70;
    if (w === 13) age = 22 + (h >>> 7) % 18; /* Kadın Doğum */
    if (w === 29) age = 68 + (h >>> 7) % 25; /* Yaşlı Bakımı */
    const title = age < 14 ? '' : age >= 60 ? (female ? ' Teyze' : ' Amca') : (female ? ' Hanım' : ' Bey');
    const icon = age < 14 ? (female ? '👧' : '👦') : age >= 60 ? (female ? '👵' : '👴') : (female ? '👩' : '👨');
    const [complaint, thanks] = world.cases[(h >>> 11) % world.cases.length];
    return { name: name + title, age, icon, complaint, thanks };
  }

  /* Başhekim vizitesi (her 10. bölüm) */
  function bossLine(idx, worldName) {
    const lines = [
      `Bugün ${worldName} servisinde vizite var. Bakalım ekibin ne kadar hazır!`,
      `${worldName} servisinin en zor vakası seni bekliyor. Sana güveniyorum.`,
      `Vizite saati! ${worldName} ekibi hazırsa başlayalım.`
    ];
    return lines[hash(idx) % lines.length];
  }

  const api = { NURSE, CHIEF, WORLDS, patient, bossLine, intro: w => (WORLDS[w] || {}).intro || '' };
  root.KumStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
