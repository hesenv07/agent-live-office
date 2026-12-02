# Napoleon HQ — dizayn qeydləri (AZ)

> Quraşdırma və config üçün əsas [README](../README.md)-yə baxın. Bu fayl vizual və davranış detallarıdır.

**Ofis token xərcləmir.** Heç bir Claude / LLM çağırmır: yalnız lokal faylları oxuyur (JSONL quyruqları, STATE.md, runs.log, lock-lar). Claude session-larına heç bir əlavə iş yaratmır.

Agent şirkətinin real-time 3D ofisi. Hər Claude Code session / subagent ofisdə bir insandır: işləyəndə masada yazır (monitor yanır, başının üstündə alət adı: `Edit`, `Bash`…), boşda lounge-da gəzir / qəhvə içir, icazə gözləyəndə `?`, gecə `zzz`.

## İşə salmaq
```bash
export PATH=/opt/homebrew/opt/node@22/bin:$PATH
cd ~/Company/napoleon-hq && npm install && npm start      # → http://127.0.0.1:4242
./install.sh                               # login-də avtomatik (LaunchAgent com.agentcompany.office)
```
> **macOS icazəsi:** şirkət `~/Company`-dədir (Desktop deyil), ona görə launchd-dən işləyən `node` üçün Full Disk Access lazım deyil. `./install.sh` kifayətdir.

Build lazım deyil: frontend plain ES modules + three.js 0.187.0 (npm, `/vendor/three`).

## v2: nə görünür
- **Canlı lent** (sağda; mobildə aşağıdakı ticker): hər alət hadisəsi `saat · agent · otaq · alət · qısa mətn`, ən yenisi yuxarıda, 50 hadisə. Klik → kamera həmin agentə uçur.
- **İndi işləyir**: ümumi say (KPI), hər otağın 3D lövhəsində və Komanda siyahısında.
- **Handoff**: Baş agent subagent yaradanda yeni agent qapıdan girib masasına gedir, parlayan "tapşırıq" qövsü Baş agentdən ona uçur; bitirəndə geri qövs gedir.
- **Daimi heyət** hər zaman masasındadır (işləmirsə rahat oturur, ətrafa baxır, arada kofe içir). Müvəqqəti Claude session/subagent-lər boş masaya oturur, iş bitəndən ~10 dəq sonra qalxıb çıxır.
- Gün/gecə **Bakı vaxtı** ilə (pəncərələrdə Bakı siluetı, Alov qüllələri). Test: `?hour=13`.

## v4: nə yenidir
- **Rəhbərlik = yalnız founder + Baş agent.** Founder (Arif) böyük CEO "taxt" ofisində: 3 m qoz masa (qızıl haşiyə, yaşıl dəri üz, "N" medalyon), hündür arxalı qırmızı məxmər taxt + qızıl tac, fars xalçası, gerb, qırmızı bannerlər, Azərbaycan + Napoleon bayraqları, qızıl torşerlər, çilçıraq, qlobus. Ön otaqda (şüşə arakəsmə, "ARIF · CEO" lövhəsi) katibə Sofia. Rəhbərlik şöbəsinə düşən digər canlı agentlər toplantı otağının dəyirmi masasında noutbukla işləyir (otaq dolu olanda da ora, sonra ayaq üstə ayrıca yerlər).
- **Canlı agentlərin adları həmişə görünür** (bug fix): əvvəl etiket toqquşma yoxlaması yalnız adı ölçürdü, işləyən agentin alət balonu digərinin adını örtürdü; indi balon + ad bir qutudur, sıxlıqda balon gizlənir, ad qalır. Eyni anda yaranan agentlər qapıdan 1.4 san aralıqla girir.
- **Gender:** bütün işçilər (daimi heyət + canlı agentlər) kişidir; `office.json`-da qadın persona yazılsa belə kişi modelinə çevrilir (`maleModel`). Ofisdəki yeganə qadınlar NPC-dir: katibə və xidmətçi.
- **Klik → salam:** personaj kameraya dönür (oturubsa ayağa qalxır), sağ əlini yelləyir (`pose.js` → `wave`), sonra işə qayıdır.
- **Xidmətçi** otaqları növbə ilə gəzir (yalnız qapılar + masa arası keçidlər), dayanıb şvabra ilə silir; vedrə yanında.
- **İki pişik** (primitivlərdən, `pets.js`): ağ "Sultan" CEO otağında yataqda/xalçada yatır, arada gəzinir; narıncı "Zəncəfil" dəhliz + lobbidə gəzir, oturur, yatır.
- **Mətbəx** (lobbinin şimalı: piştaxta, 2 kofe aparatı, çaydan, lavabo, soyuducu, kiçik masa) və **WC** (lobbinin cənubu) — v4.1-də yenidən quruldu, aşağıya bax.
- **Naviqasiya:** sol düymə/bir barmaq = sürüşdür, sağ düymə/iki barmaq = fırlat, təkər/pinch = kursora zoom; WASD/oxlar, Q/E, +/−, R (sıfırla), 1–9 (otaqlar), Esc. 2× klik/2× toxunuş adama/otağa uçur. Sağda +/−/⟲/⟳/⌖ düymələri, aşağıda **◎ Otaqlar** menyusu (CEO taxtı, şöbələr, mətbəx, WC, lobbi). Kamera divarların üstündən (y ≥ 4.1) aşağı enmir, hədəf ofisdən çıxmır.
- Yoxlama: `node scripts/verify-seats.mjs` (otaq + ad etiketi), `node scripts/verify-paths.mjs [san]` (səfərlər/xidmətçi/pişiklər divardan keçmir). Bütün skriptlər `HQ_URL=http://127.0.0.1:<port>/` qəbul edir.

## v4.1: real WC, oyun guşəsi, realist temp
- **WC** (açıq tavan, cənub divarı alçaq şüşə → "Ümumi" və yaxın kameradan görünür): 3 kabin şimal divarı boyu, qapıları kameraya baxır. Agent içəri girir, **kabin qapısını açır** (menteşə ilə fırlanır), girir, dönüb **unitazda oturur** 25–60 san; qapı bağlanır və işıq **qırmızı** olur. Sonra qalxır, səssiz yuyulma halqası, qapı açılır, çıxır, qapı bağlanır (işıq yaşıl), **lavaboda əl yuyur** və masaya qayıdır. Bəziləri qısa müddət (10–18 san) **pissuarda** dayanır (2 ədəd, arakəsmə ilə). Heç kim qapıda gözdən itmir. Geyimli, detalsız.
- **Oyun guşəsi** (mətbəxin şərqində, divarsız; mətbəx tərəfində alçaq arakəsmə): divarda böyük TV-də **futbol video oyunu** (`football.js`: yaşıl meydança, 5×5 nöqtə-oyunçu, top, küncdə hesab + dəqiqə, "GOAL!" banneri; CanvasTexture 320×180, oyun gedəndə 10 fps, boşda "PRESS START" 1 fps), divan, kreslo, jurnal masası, xalça, puf, konsol, səsgücləndiricilər. Boş agentlər 2–3 nəfərlik qrupla gəlir, divanda **pultla** oynayır (əllərdə pult, baş TV-yə); TV-də qol olanda həmin komandanın oyunçuları **ayağa qalxıb əllərini qaldırır, hoppanır**, uduzan oturub başını tutur. 3 nəfərlik qrupda bəzən biri ayaq üstə baxır.
- **Temp** (`public/js/trips.js` başında sabitlər): eyni anda mətbəx+WC-də ən çox **2** agent (`MAX_AWAY`); hər agent ən çox **8–12 dəq-də bir** (`TRIP_GAP`, təsadüfi); ofis üzrə səfər başlanğıcları arası ≥ 1–2.5 dəq (`START_GAP`); WC səfərlərin ~30%-i (`WC_SHARE`), onların ~45%-i pissuar; oyun guşəsində eyni anda **1 qrup**, 2–3 nəfər, **5–10 dəq**, sessiyalar arası 6–15 dəq. Yalnız `idle` agentlər gedir; işə (və ya icazə gözləməyə) çağırılan dərhal — kabindəysə qapını açıb — masasına qayıdır.
- **"Ümumi" kamera** bütün ofisi (mətbəx, oyun guşəsi, WC, lobbi daxil) panellərdən kənar sahəyə avtomatik sığdırır (`scene.js → fitHome`). ◎ Otaqlar menyusunda "Oyun guşəsi (TV)".
- Yoxlama: `node scripts/verify-paths.mjs [san]` (mətbəx, kabin, pissuar, lavabo, oyun guşəsi: 0 divar/arakəsmə/divan keçidi, kabinə yalnız açıq qapıdan, heç kim gözdən itmir), `node scripts/verify-pacing.mjs` (brauzersiz, 4 saatlıq sürətləndirilmiş planlayıcı testi), `LOUNGE=1 node scripts/perf.mjs`, `node scripts/shots-v41.mjs` (→ `screenshots/v41-*.png`).
- Performans (M1 Pro, A/B eyni anda, `perf.mjs` median): v4 Yüksək 52–55 / Orta 60 fps → v4.1 52–55 / 56–60 fps; draw call ~745 hər ikisində (statik mebel birləşdirilir; yalnız 3 kabin qapısı, işıqlar, yuyulma halqaları və TV ekranı ayrıca). Pult həndəsəsi + materialı bütün personajlar üçün bir dəfə yaranır, lazım olanda.

## Yeni şöbə əlavə etmək (kod dəyişmədən)
`departments/<qovluq>/` yarat → işləyən ofisdə yeni otaq ~2 san-də görünür (grid sağa böyüyür). İstəsən `office.json`:
```json
{ "name": "Marketing", "color": "#9D7BFF", "order": 5,
  "roster": [ { "id": "smm", "name": "Nihad", "role": "SMM", "persona": "punk-man", "props": ["headphones"], "desk": ["laptop"], "model": "sonnet" } ] }
```
`persona` (yalnız kişi): suit-man, hoodie-man, casual-man, punk-man, beard-man. `props`: glasses, headset, headphones. `desk`: monitor, dual, wide, laptop, papers, drawpad, controller, mic, tablet. Planlı runner üçün `"schedule": { "time": "06:45", "label": "<launchd label>", "lock": "/tmp/company-x.lock", "match": "x/task", "prompt": "/skill" }` (bax `research/office.json`). `office.json` yoxdursa ad STATE.md başlığından, rəng palitradan götürülür. `_` ilə başlayan qovluqlar nəzərə alınmır.

## Görünüş və keyfiyyət
- Default **Kino** kamera (alçaq 3/4, yaxın, yüngül DoF); **Ümumi** — yuxarıdan bütün ofis.
- **✦ Yüksək / Orta** düyməsi: Yüksək = 1.5× piksel, kölgə 2048, tilt-shift DoF; Orta = 1.15×, kölgə 1024, DoF yox. Seçim brauzerdə yadda qalır. AO (GTAO) ağırdır, yalnız `?ao=1` ilə.
- HDRI işıq (Poly Haven CC0), PBR döşəmə (beton dəhliz, xalça plitələr, palıd), müasir masalar + parça arakəsmələr, asma LED-lər, lobbi + "Napoleon" resepsiyası, monitorlarda real UI (redaktor / terminal / brauzer / dashboard).
- Statik həndəsə materiala görə birləşdirilir (~1400 → ~700 draw call). M1 Pro (Chromium): Yüksək ~53 fps, Orta 60 fps. v4 (A/B eyni yük altında, `scripts/perf.mjs` median): v3 Yüksək 46–48 / Orta 53–54 fps → v4 43 / 48 fps; draw call (kölgəsiz kadr) 766 → ~808, 32 personaj (+katibə, xidmətçi), 2 pişik. Pişik və şvabra hissələri vertex-rəngli tək mesh-lərə birləşdirilib, `pose.js` kadr başına vektor yaratmır.

## Performans
JSONL inkremental oxunur (hər faylın son byte offset-i). İlk tanışlıqda yalnız baş 256 KB + son ≤1.5 MB; bir artım ≤4 MB. fs.watch + 2 san polling. `GET /api/health`: RSS, oxunan byte, fayl sayı.

## Data mənbələri (hamısı yalnız oxunur)
- `~/.claude/projects/**/*.jsonl` + `<session>/subagents/*.jsonl` — personajlar. Aktiv: son 2 dəq, boş: 2–30 dəq; bitmiş subagent 10 dəq masada qalır, sonra çıxır.
- Şöbə: cwd / toxunulan yollar (`departments/<x>`), "scrapyard" → Games, yoxsa rəhbərin otağı.
- `departments/*/office.json` — otaq adı, rəngi, daimi heyət, runner cədvəli.
- `logs/runs.log`, `/tmp/company-<şöbə>.lock`, `bin/schedule.sh status` — Research Collector (03:00), Brief yazarı (06:45).
- `departments/*/state/STATE.md`, `INBOX.md`, `reports/*.md` — otaq paneli. KPI: aktiv, bu gün, run-lar, son hesabat, Scrapyard art PNG sayı, son test.
- `GET /api/state` (JSON), `GET /api/events` (SSE, dəyişiklikdə ~1 san debounce).

## Təhlükəsizlik
Server yalnız `127.0.0.1`-ə bağlanır. Transkriptdən yalnız qısa xülasə gedir (alət adı, ≤80 simvol təsvir/əmr, fayl adı — məzmun yox); token/açara oxşar sətirlər `•••` ilə gizlədilir. `~/.claude`-a heç nə yazılmır.

## Struktur
`server/` (index, sessions, company, redact, config) · `public/js/` (scene, rooms, characters, trips, football, pose, pets, layout, ui, wallboard, assets) · `public/models/` (CC0, bax `LICENSES.md`) · `scripts/shots.mjs` (Playwright ekranları → `screenshots/`, `HOUR=13` gündüz), `scripts/simulate.mjs` (handoff ardıcıllığı → `screenshots/handoff-1..4.png`).
Üslubu dəyişmək: `layout.js` (plan, persona-lar), `rooms.js` (mebel), `scene.js` (işıq, post-fx).
