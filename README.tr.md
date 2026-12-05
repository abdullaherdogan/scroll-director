# ScrollDirector

Scroll hareketini sahne, kamera ve katmanlardan oluşan sinematik bir zaman çizelgesine dönüştürür. Bağımlılıksız TypeScript çekirdeği; npm/ESM, doğrudan `<script>` ve React/Next.js kullanımında aynı motoru paylaşır.

**0.1.0 yerel geliştirme sürümüdür. npm'e henüz yayımlanmadı.** Paket adı `scroll-director` olarak hazırlandı; adın registry'de bulunmaması rezervasyon anlamına gelmez.

[Ayrıntılı API ve İngilizce dokümantasyon](README.md) · [Mimari](docs/architecture.md)

Kod asistanına [ScrollDirector kullanım becerisini](skills/scroll-director/SKILL.md) okutabilirsin. Paket kurulduğunda dosya `node_modules/scroll-director/skills/scroll-director/SKILL.md` altında bulunur.

## Çalıştırmadan hazırlama ve kontrol

```sh
npm install
npm run check
```

Build ve test komutları uygulama/HTTP sunucusu başlatmaz. Build sonrasında `demo/showcase.html` dosyasını kendi mevcut statik sunucundan açabilirsin. Demo üç sahne, bağımsız dağ katmanları, nesne birleşmesi, timeline slider'ı, sıfırlama ve altı geçiş seçimi içerir. Video oynatılmaz; örnek doğrudan kütüphaneyi kullanır.

Tanıtım ve dokümantasyon sitesi için kütüphane build'inden sonra `npm run website:build` çalıştır. Kökteki `index.html`, üretilen `website/dist/` sitesine yönlendirir. `npm run website:check` siteyi sunucu başlatmadan test eder. GitHub Pages akışı hazırdır; depo adını sonradan ayarlamak için [website/README.md](website/README.md) dosyasını kullan.

Başka projeye yerel kurulum:

```sh
npm pack
# Tüketici projede, üretilen dosyanın gerçek yolunu kullan:
npm install /dosyanin/yolu/scroll-director-0.1.0.tgz
```

## React / Next.js

```tsx
"use client";
import { Director, Scene, Layer, Camera } from "scroll-director/react";
import "scroll-director/style.css";

export default function Story() {
  return <Director>
    <Scene id="giris" duration={2000}>
      <Camera zoom={[1, 1.2]} rotate={[0, 3]} />
      <Layer depth={0.1}><img src="/gokyuzu.png" alt="" /></Layer>
      <Layer depth={0.5}><img src="/daglar.png" alt="" /></Layer>
      <Layer animate={{ opacity: [1, 0], y: [0, -100] }}>
        <h1>Dünyayı keşfet</h1>
      </Layer>
    </Scene>
    <Scene id="yolculuk" duration={1500} transition="dissolve">
      <Layer><h2>Yeni bir macera</h2></Layer>
    </Scene>
  </Director>;
}
```

React girişi `scroll-director/react` altındadır; ana paket React yüklemez. React 18/19 ve Strict Mode desteklenir. Next.js için `"use client"` sınırı derleme çıktısında korunur. SSR sırasında içerikler normal akışta okunabilir; motor effect sonrasında bağlanır.

Sahneler `Director` altında doğrudan bulunmalı; fragment kullanılabilir. Katman ve kamera sahne içinde konumlanır. Bir sahnede tek kamera bulunur. `id` verilmezse React üretir; programatik gezinme için sahnelere `id` ver. Çocuk içeriklerin yerleşimini CSS ile tanımla. Motor motion wrapper'larının transform/opacity/filter özelliklerini yönetir; kendi transform'unu bir iç elemana uygula.

## Saf JavaScript

```html
<link rel="stylesheet" href="./dist/scroll-director.css" />
<div id="film">
  <section id="giris"><h1 class="baslik">Dünyayı keşfet</h1></section>
  <section id="yolculuk"><h2>Yeni bir macera</h2></section>
</div>
<script src="./dist/scroll-director.browser.js"></script>
<script>
  const film = ScrollDirector.createDirector(document.querySelector("#film"), {
    scenes: [
      { id: "giris", element: "#giris", duration: 2000,
        camera: { zoom: [1, 1.2] },
        layers: [{ id: "baslik", element: ".baslik", animate: { y: [40, -40] } }] },
      { id: "yolculuk", element: "#yolculuk", duration: 1500, transition: "dissolve" },
    ],
  });
  // film.seek(0.5); film.goTo("yolculuk"); film.destroy();
</script>
```

npm kullanımında aynı API'yi `import { createDirector } from "scroll-director"` ile al, CSS dosyasını ayrıca import et. Vanilla adaptörü sahne/kamera/katman sarmalayıcılarını oluşturur; `destroy()` orijinal DOM sırasını, stilleri ve erişilebilirlik özelliklerini geri yükler. React'in yönettiği DOM için React adaptörünü kullan.

## Zaman çizelgesi

`duration` **milisaniye değil, CSS pikseli cinsinden scroll mesafesidir**. 2000 px kaydırma, 2000 süreli sahneyi tamamlar. Yukarı kaydırma aynı durumu geriye doğru hesaplar. Wheel/touch ele geçirilmez; snap, scroll kilitleme ve sürekli çalışan animasyon döngüsü yoktur.

Geçişler gelen sahnede tanımlanır. String geçiş 300 px ek mesafe kullanır; `{ type: "mask", duration: 400 }` ile değiştirilebilir. Önceki sahne 1, yeni sahne 0 ilerlemesinde beklerken geçiş oynar; yeni sahnenin kendi saati geçiş sonrasında başlar. İlk sahnenin geçişi yok sayılır. `cut` ek mesafe kullanmaz.

Geçişler: `cut`, `fade`, `dissolve`, `zoom`, `mask`, `blur`. Kamera: `x/y/z`, `zoom`, `rotate`, `rotateX/Y`. Katman animasyonu: `x/y/z`, `scale`, `scaleX/Y`, `rotate`, `rotateX/Y`, `opacity`, `blur`. Konumlar px, açılar derecedir.

`depth` dikey parallax ekler: `-depth × sahneYüksekliği × 0.25 × ilerleme`. Her özellik sabit sayı, eşit aralıklı sayı dizisi veya `{ values, offsets, easing }` keyframe yapısı alır. `start/end`, katmanın sahne içindeki 0–1 arası çalışma aralığıdır. Metin sekansı farklı aralıklarda çalışan katmanlarla kurulur. Nesne birleşmesi, her parçanın ayrı katmanda hareket etmesiyle sağlanır; otomatik mesh parçalama yoktur.

## Kontrol ve erişilebilirlik

- `getSnapshot()`: Global/sahne ilerlemesinin kopyası; destroy sonrası `null`.
- `seek(0.5)`: Gerçek scroll konumunu timeline'ın ortasına taşır.
- `goTo("yolculuk", { progress: 0.4 })`: Sahnenin %40'ına gider.
- `refresh()`: Ölçümleri yeniler. Boyut değişmeden host'un konumu değişirse çağır.
- `on("update" | "scenechange", callback)`: Abonelik ve iptal fonksiyonu.
- `destroy()`: Event/observer/frame temizliği; tekrar çağrılabilir.

React'te `ref<DirectorHandle>` ile aynı metodlar kullanılır. Director seçenekleri: `height`, üst scroll alanı için `scroller`, `reducedMotion`, `onUpdate`, `onSceneChange`. React'te `onError` da bulunur.

Azaltılmış hareket varsayılan olarak sistem tercihini izler. Bu modda pin/parallax/kamera ve opacity gizleme kapanır; tüm sahneler normal belge akışında görünür ve okunur. Gezinme sahnenin statik başlangıcına gider. Aktif olmayan sinematik sahneler ve tamamen transparan katmanlar `inert` olur. Klavye ve dokunmatik scroll doğal çalışır. Fiziksel mobil cihaz doğrulaması henüz yapılmadı.

## Sınırlar ve sonraki aşama

Bu sürümde WebGL, görsel Studio editörü, otomatik metin bölme, ses/video senkronu ve yatay scroll sürücüsü yok. `scroll-director/timeline` saf, DOM içermeyen bir giriş noktasıdır; JSON uyumlu sahne modeli ileride editörün temelini oluşturabilir. React tanımları değişince motor mevcut scroll konumunda yeniden bağlanır; timeline mesafesinin değişmesi ilerleme oranını değiştirebilir.

Tarayıcı testleri sentetik HTTPS isteklerini bellekten karşılar, sunucu açmaz. Test ekran görüntüleri `artifacts/` altına yazılır. Kontrol kapsamı ve seçeneklerin tamamı İngilizce README'de bulunur.

MIT lisanslıdır. SVG örnek varlıkları bu proje için hazırlanmıştır.
