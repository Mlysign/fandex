# Google Play store texts: the six other languages

_Written 2026-12-23 at Nils's word, from the English and German texts in [store-listing.md](store-listing.md) (title A, short description A, the full description with the Steam line). Machine translated in the informal form, like the app: no native speaker has read them. App terms match `mobile/src/lib/i18n` as of that day; if a term changes there, change it here._

**State: not in Play Console yet.** Entering them as drafts needs Nils's PC (his Chrome). In Play: Grow users > Store presence > Store listings, "Manage translations", add the languages below, paste. Menu names are from memory, so follow what Play shows. Nothing is sent for review by this.

- **Do not send these for review with a bundle older than the translated app.** The descriptions say the app comes in eight languages; the 0.3.79 bundle in Internal testing is English only.
- **Images.** The six languages have no captions of their own. A listing without its own images should show the default language's; check that in Play when entering them.
- **Spanish** goes into es-ES and es-419 with the same text. It avoids words only one side uses.
- **The widget is not named** in these texts: its name in Android's widget picker is still the English "Up next" in every language (`mobile/modules/up-next-widget/android/src/main/res/values/strings.xml`).
- Limits: title 30, short description 80, full description 4,000, release notes 500. Every count is at the bottom.

---

## Español (es-ES, es-419)

### Title
<!-- count:es-title -->
```text
Fandex: Descubre lo que viene
```

### Short description
<!-- count:es-short -->
```text
Películas, series, juegos y libros en un solo lugar, con calendario y avisos.
```

### Full description
<!-- count:es-full -->
```text
Películas, series, juegos y libros en una sola biblioteca. Mira qué se estrena próximamente y cuánto te va a gustar, probablemente, antes de empezar.

Valora tus series. Encuentra tu próximo libro.
Valora del 1 al 10 lo que has visto, jugado y leído. Fandex aprende de esas valoraciones en todos los tipos de contenido, así que las series que te encantaron ayudan a elegir tu próximo libro. En Inicio verás sugerencias que aún no están en tu biblioteca, con una mezcla de todo lo que sigues.

Todo lo que esperas, en un solo calendario.
Películas, series, juegos y libros comparten una vista mensual, con las fechas de estreno de tu país. Añade un título a tu lista de deseos y tu teléfono te avisa a las 9 de la mañana del día en que sale. También te avisa de la nueva temporada de una serie que llevas al día y de su próximo episodio.

Tus gustos, en números.
Abre un título y Fandex te muestra cuánto te gustará probablemente: una estimación de la valoración que tú le darías. Ese número es el Fandex Score. Sale solo de tus propias valoraciones y de lo que compone el título: sus etiquetas y las personas y los estudios que hay detrás. Lo que opinan los demás no cuenta. Toca el signo de interrogación que tiene al lado para ver qué lo hizo subir o bajar. En Insights ves qué etiquetas, personas y estudios valoras más alto o más bajo.

Además
- Sincroniza con Trakt. Tus valoraciones, tu watchlist y los episodios vistos se mantienen iguales en ambos sentidos.
- Conecta Steam para traer tus juegos y tu lista de deseados de Steam.
- Importa tus valoraciones y tu watchlist desde un archivo exportado de Letterboxd o IMDb.
- Marca los episodios a medida que los ves, con o sin Trakt.
- Un widget muestra tu próximo episodio en la pantalla de inicio. Márcalo ahí mismo, sin abrir la app.
- Tu biblioteca y el catálogo se guardan en tu teléfono, así que la búsqueda y tus listas funcionan sin conexión.
- Descarga una copia de tus datos o elimina tu cuenta desde Ajustes.
- La misma cuenta funciona en tu navegador, en fandex.org.

La app está en español, inglés, alemán, francés, portugués, italiano, chino simplificado y japonés. Los títulos se muestran en el idioma que elijas, si se conoce su traducción.

Fandex lo hace una sola persona. Si algo está mal o falta, escribe a hello@fandex.org.

Avisos
Fandex usa Trakt, pero no cuenta con el respaldo ni la certificación de Trakt.
Este producto usa TMDB y las API de TMDB, pero no cuenta con el respaldo, la certificación ni ningún otro tipo de aprobación de TMDB.
Los datos de juegos provienen de IGDB. Los datos de libros provienen de Open Library y Hardcover.
```

### Release notes
<!-- count:es-notes -->
```text
La primera versión pública de Fandex.

Películas, series, juegos y libros en una sola biblioteca.
Todos los estrenos en un calendario, con las fechas de tu país.
Avisos a las 9 el día del estreno, con cada temporada nueva y el próximo episodio.
Valora del 1 al 10. Fandex estima cuánto te gustará el resto, solo con tus valoraciones.
Sincroniza con Trakt y Steam, o importa desde Letterboxd o IMDb.

¿Algo está mal o falta? Escríbeme con «Enviar comentarios», en la pestaña «Tú».
```

---

## Français (fr-FR)

### Title
<!-- count:fr-title -->
```text
Fandex : Découvre la suite
```

### Short description
<!-- count:fr-short -->
```text
Films, séries, jeux et livres au même endroit, avec calendrier et rappels.
```

### Full description
<!-- count:fr-full -->
```text
Films, séries, jeux et livres dans une seule bibliothèque. Vois ce qui sort bientôt, et à quel point ça devrait te plaire avant même de commencer.

Note tes séries. Trouve ton prochain livre.
Note de 1 à 10 ce que tu as vu, joué et lu. Fandex apprend de ces notes, tous types d’œuvres confondus : les séries que tu as adorées aident à choisir ton prochain livre. L’accueil te propose des titres qui ne sont pas encore dans ta bibliothèque, en mélangeant tout ce que tu suis.

Tout ce que tu attends, dans un seul calendrier.
Films, séries, jeux et livres partagent une même vue mensuelle, avec les dates de sortie de ton pays. Ajoute un titre à ta liste d’envies et ton téléphone te le rappelle à 9 h le jour de sa sortie. Pareil pour la nouvelle saison d’une série où tu es à jour, et pour son prochain épisode.

Tes goûts, en chiffres.
Ouvre un titre et Fandex te montre à quel point il devrait te plaire : une estimation de la note que tu lui donnerais. Ce chiffre, c’est le Fandex Score. Il vient uniquement de tes propres notes et de ce qui compose le titre : ses tags, et les personnes et studios derrière. L’avis des autres ne compte pas. Touche le point d’interrogation à côté pour voir ce qui l’a fait monter ou baisser. Insights te montre quels tags, personnes et studios tu notes bien ou mal.

Et aussi
- Synchronise avec Trakt. Tes notes, ta watchlist et les épisodes vus restent à jour dans les deux sens.
- Connecte Steam pour récupérer tes jeux et ta liste de souhaits Steam.
- Importe tes notes et ta watchlist depuis un fichier d’export Letterboxd ou IMDb.
- Coche les épisodes au fil de ton visionnage, avec ou sans Trakt.
- Un widget affiche ton prochain épisode sur l’écran d’accueil. Coche-le directement, sans ouvrir l’app.
- Ta bibliothèque et le catalogue sont gardés sur ton téléphone : la recherche et tes listes marchent hors ligne.
- Télécharge une copie de tes données ou supprime ton compte dans les Paramètres.
- Le même compte fonctionne dans ton navigateur sur fandex.org.

L’app est disponible en français, anglais, allemand, espagnol, portugais, italien, chinois simplifié et japonais. Les titres s’affichent dans la langue que tu choisis, quand leur traduction est connue.

Fandex est fait par une seule personne. Si quelque chose est faux ou manque, écris à hello@fandex.org.

Mentions
Fandex utilise Trakt mais n’est ni approuvé ni certifié par Trakt.
Ce produit utilise TMDB et les API de TMDB, mais n’est ni soutenu, ni certifié, ni approuvé de quelque autre manière par TMDB.
Les données sur les jeux viennent d’IGDB. Les données sur les livres viennent d’Open Library et de Hardcover.
```

### Release notes
<!-- count:fr-notes -->
```text
La première version publique de Fandex.

Films, séries, jeux et livres dans une seule bibliothèque.
Toutes les sorties dans un calendrier, aux dates de ton pays.
Un rappel à 9 h le jour de la sortie, pour une nouvelle saison et le prochain épisode.
Note de 1 à 10. Fandex estime la note que tu donnerais au reste, d’après tes seules notes.
Synchro avec Trakt et Steam, import depuis Letterboxd ou IMDb.

Un problème, un manque ? Écris-moi via « Envoyer un avis », onglet « Toi ».
```

---

## Português do Brasil (pt-BR)

### Title
<!-- count:pt-title -->
```text
Fandex: Saiba o que vem aí
```

### Short description
<!-- count:pt-short -->
```text
Filmes, séries, jogos e livros em um só lugar, com calendário e lembretes.
```

### Full description
<!-- count:pt-full -->
```text
Filmes, séries, jogos e livros em uma só biblioteca. Veja o que vai ser lançado e o quanto você provavelmente vai gostar, antes mesmo de começar.

Avalie suas séries. Encontre seu próximo livro.
Avalie de 1 a 10 o que você assistiu, jogou e leu. O Fandex aprende com essas avaliações em todos os tipos de mídia, então as séries que você amou ajudam a escolher seu próximo livro. O Início sugere títulos que ainda não estão na sua biblioteca, misturando tudo o que você acompanha.

Tudo o que você está esperando, em um só calendário.
Filmes, séries, jogos e livros dividem a mesma visão mensal, com as datas de lançamento do seu país. Coloque um título na sua lista de desejos e seu celular avisa às 9 da manhã do dia em que ele sai. O mesmo vale para a nova temporada de uma série que você acompanha em dia e para o próximo episódio dela.

Seu gosto, em números.
Abra um título e o Fandex mostra o quanto você provavelmente vai gostar dele: uma estimativa da nota que você daria. Esse número é o Fandex Score. Ele vem só das suas próprias avaliações e do que compõe o título: as tags e as pessoas e os estúdios por trás dele. O que os outros acham não conta. Toque no ponto de interrogação ao lado para ver o que fez o número subir ou descer. O Insights mostra quais tags, pessoas e estúdios você avalia bem ou mal.

E mais
- Sincronize com o Trakt. Suas avaliações, sua watchlist e os episódios assistidos ficam iguais nos dois sentidos.
- Conecte a Steam para trazer seus jogos e sua lista de desejos da Steam.
- Importe suas avaliações e sua watchlist de um arquivo exportado do Letterboxd ou do IMDb.
- Marque os episódios conforme assiste, com ou sem o Trakt.
- Um widget mostra seu próximo episódio na tela inicial. Marque ali mesmo, sem abrir o app.
- Sua biblioteca e o catálogo ficam no seu celular, então a busca e suas listas funcionam offline.
- Baixe uma cópia dos seus dados ou exclua sua conta nas Configurações.
- A mesma conta funciona no navegador, em fandex.org.

O app está disponível em português, inglês, alemão, espanhol, francês, italiano, chinês simplificado e japonês. Os títulos aparecem no idioma que você escolher, quando há uma tradução conhecida.

O Fandex é feito por uma só pessoa. Se algo estiver errado ou faltando, escreva para hello@fandex.org.

Avisos
O Fandex usa o Trakt, mas não é endossado nem certificado pelo Trakt.
Este produto usa o TMDB e as APIs do TMDB, mas não é endossado, certificado nem aprovado de qualquer outra forma pelo TMDB.
Os dados de jogos vêm do IGDB. Os dados de livros vêm da Open Library e do Hardcover.
```

### Release notes
<!-- count:pt-notes -->
```text
A primeira versão pública do Fandex.

Filmes, séries, jogos e livros em uma só biblioteca.
Todos os lançamentos em um calendário, com as datas do seu país.
Lembretes às 9h no dia do lançamento, na nova temporada e no próximo episódio.
Avalie de 1 a 10. O Fandex estima sua nota para o resto, só com as suas avaliações.
Sincronize com Trakt e Steam, ou importe do Letterboxd ou IMDb.

Algo errado ou faltando? Fale comigo em “Enviar feedback”, na aba “Você”.
```

---

## Italiano (it-IT)

### Title
<!-- count:it-title -->
```text
Fandex: Scopri cosa arriva
```

### Short description
<!-- count:it-short -->
```text
Film, serie, giochi e libri in un unico posto, con calendario e promemoria.
```

### Full description
<!-- count:it-full -->
```text
Film, serie, giochi e libri in un’unica libreria. Guarda cosa esce prossimamente e quanto probabilmente ti piacerà, prima ancora di iniziare.

Vota le tue serie. Trova il tuo prossimo libro.
Vota da 1 a 10 quello che hai visto, giocato e letto. Fandex impara da questi voti su ogni tipo di contenuto, quindi le serie che hai amato aiutano a scegliere il tuo prossimo libro. La Home ti suggerisce titoli che non sono ancora nella tua libreria, mescolando tutto ciò che segui.

Tutto quello che aspetti, in un unico calendario.
Film, serie, giochi e libri condividono la stessa vista mensile, con le date di uscita del tuo Paese. Metti un titolo nella lista dei desideri e il telefono te lo ricorda alle 9 del mattino del giorno in cui esce. Lo stesso vale per la nuova stagione di una serie con cui sei in pari e per il suo prossimo episodio.

I tuoi gusti, in numeri.
Apri un titolo e Fandex ti mostra quanto probabilmente ti piacerà: una stima del voto che gli daresti. Quel numero è il Fandex Score. Nasce solo dai tuoi voti e da ciò che compone il titolo: i suoi tag e le persone e gli studi che ci sono dietro. Quello che pensano gli altri non conta. Tocca il punto interrogativo accanto per vedere cosa lo ha alzato o abbassato. Insights ti mostra a quali tag, persone e studi dai voti alti o bassi.

E inoltre
- Sincronizza con Trakt. I tuoi voti, la tua watchlist e gli episodi visti restano allineati in entrambe le direzioni.
- Collega Steam per importare i tuoi giochi e la tua lista dei desideri di Steam.
- Importa i tuoi voti e la tua watchlist da un file esportato da Letterboxd o IMDb.
- Spunta gli episodi mentre li guardi, con o senza Trakt.
- Un widget mostra il tuo prossimo episodio nella schermata Home del telefono. Spuntalo lì, senza aprire l’app.
- La tua libreria e il catalogo restano sul telefono, quindi la ricerca e le tue liste funzionano offline.
- Scarica una copia dei tuoi dati o elimina il tuo account dalle Impostazioni.
- Lo stesso account funziona nel browser su fandex.org.

L’app è disponibile in italiano, inglese, tedesco, spagnolo, francese, portoghese, cinese semplificato e giapponese. I titoli compaiono nella lingua che scegli, quando la traduzione è nota.

Fandex è fatto da una sola persona. Se qualcosa è sbagliato o manca, scrivi a hello@fandex.org.

Note
Fandex usa Trakt ma non è approvato né certificato da Trakt.
Questo prodotto usa TMDB e le API di TMDB, ma non è sostenuto, certificato né altrimenti approvato da TMDB.
I dati sui giochi provengono da IGDB. I dati sui libri provengono da Open Library e Hardcover.
```

### Release notes
<!-- count:it-notes -->
```text
La prima versione pubblica di Fandex.

Film, serie, giochi e libri in un’unica libreria.
Tutte le uscite in un calendario, con le date del tuo Paese.
Promemoria alle 9 il giorno dell’uscita, per la nuova stagione e il prossimo episodio.
Vota da 1 a 10. Fandex stima il voto che daresti al resto, solo dai tuoi voti.
Sincronizza con Trakt e Steam, o importa da Letterboxd o IMDb.

Qualcosa non va o manca? Scrivimi con «Invia un feedback», nella scheda «Tu».
```

---

## 简体中文 (zh-CN)

### Title
<!-- count:zh-title -->
```text
Fandex：新作早知道
```

### Short description
<!-- count:zh-short -->
```text
电影、剧集、游戏和图书，一个应用全搞定。查看发行日期，预测你会有多喜欢。
```

### Full description
<!-- count:zh-full -->
```text
电影、剧集、游戏和图书，都在同一个库里。看看接下来有什么新作推出，并在开始之前就知道你大概会有多喜欢。

给剧集评分，找到下一本好书。
为你看过、玩过、读过的作品打 1 到 10 分。Fandex 会从所有类型的评分中学习，所以你喜爱的剧集也能帮你挑选下一本书。首页会推荐还不在你库中的作品，并混合你关注的各种类型。

你期待的一切，都在一个日历上。
电影、剧集、游戏和图书共用一个月视图，并显示你所在国家或地区的发行日期。把作品加入心愿单，手机会在发行当天早上 9 点提醒你。你已追平的剧集开播新一季或更新下一集时，也会提醒你。

用数字看懂你的品味。
打开一部作品，Fandex 会告诉你大概会有多喜欢它，也就是预测你会打多少分。这个数字就是 Fandex 评分。它只来自你自己的评分和作品本身的构成：它的标签，以及背后的人物和工作室。别人怎么看不计入其中。点击旁边的问号，就能看到是什么拉高或拉低了它。“洞察”会显示你给哪些标签、人物和工作室打分较高或较低。

更多功能
- 与 Trakt 同步。评分、待看清单和已看的分集双向保持一致。
- 连接 Steam，导入你拥有的游戏和 Steam 愿望单。
- 从 Letterboxd 或 IMDb 的导出文件导入评分和待看清单。
- 边看边标记分集，用不用 Trakt 都可以。
- 小组件会在主屏幕上显示你要看的下一集。无需打开应用，直接在那里标记。
- 你的库和目录保存在手机上，没有网络也能搜索和查看清单。
- 在“设置”中下载你的数据副本，或删除你的账户。
- 同一个账户也可以在浏览器中通过 fandex.org 使用。

应用支持简体中文、英语、德语、西班牙语、法语、葡萄牙语、意大利语和日语。使用中文界面时，作品名称目前以英文显示。

Fandex 由一个人独立开发。如果发现错误或缺失，请写信至 hello@fandex.org。

声明
Fandex 使用 Trakt，但未获得 Trakt 的认可或认证。
本产品使用 TMDB 和 TMDB API，但未获得 TMDB 的认可、认证或其他形式的批准。
游戏数据来自 IGDB。图书数据来自 Open Library 和 Hardcover。
```

### Release notes
<!-- count:zh-notes -->
```text
Fandex 的首个公开版本。

电影、剧集、游戏和图书，都在同一个库里。
所有发行日期都在一个日历上，按你所在的国家或地区显示。
发行当天早上 9 点提醒你，新一季和下一集也会提醒。
打 1 到 10 分。Fandex 只根据你自己的评分，预测你会给其他作品打多少分。
与 Trakt 和 Steam 同步，或从 Letterboxd、IMDb 导入。

有错误或缺失？在“我”标签页点击“发送反馈”告诉我。
```

---

## 日本語 (ja-JP)

### Title
<!-- count:ja-title -->
```text
Fandex: 次の楽しみがわかる
```

### Short description
<!-- count:ja-short -->
```text
映画、TV番組、ゲーム、本をひとつのアプリで。リリース日をカレンダーで確認し、リマインダーでお知らせ。
```

### Full description
<!-- count:ja-full -->
```text
映画、TV番組、ゲーム、本をひとつのライブラリに。これから何が出るのか、そして自分がどのくらい気に入りそうかを、始める前に確認できます。

TV番組を評価して、次に読む本を見つけよう。
観たもの、遊んだもの、読んだものを 1 から 10 で評価します。Fandex は作品の種類を越えてその評価から学ぶので、大好きなTV番組が次の本選びに役立ちます。ホームには、まだライブラリにない作品のおすすめが、フォローしている種類を織り交ぜて並びます。

待っている作品を、ひとつのカレンダーに。
映画、TV番組、ゲーム、本を、お住まいの国のリリース日でひと月の表示にまとめます。作品をほしいものリストに入れると、リリース日の朝 9 時にスマートフォンがお知らせします。追いついているTV番組の新シーズンや次のエピソードも同じようにお知らせします。

あなたの好みを、数字で。
作品を開くと、どのくらい気に入りそうかが表示されます。あなたが付けそうな評価を予想したこの数字が Fandex スコアです。もとになるのは、あなた自身の評価と、作品を形づくるもの、つまりタグと、作品に関わる人物やスタジオだけです。ほかの人の評価は数に入りません。横の「?」をタップすると、何がスコアを上げ下げしたのかがわかります。「インサイト」では、どのタグ、人物、スタジオに高い評価や低い評価を付けているかを確認できます。

そのほかの機能
- Trakt と同期。評価、ウォッチリスト、視聴済みのエピソードを双方向でそろえます。
- Steam と連携して、持っているゲームと Steam のウィッシュリストを取り込めます。
- Letterboxd や IMDb のエクスポートファイルから、評価とウォッチリストをインポートできます。
- Trakt があってもなくても、観たエピソードにチェックを付けられます。
- ウィジェットがホーム画面に次のエピソードを表示します。アプリを開かずに、その場でチェックできます。
- ライブラリとカタログはスマートフォンに保存されるので、検索やリストはオフラインでも使えます。
- 「設定」からデータのコピーをダウンロードしたり、アカウントを削除したりできます。
- 同じアカウントをブラウザの fandex.org でも使えます。

アプリは日本語、英語、ドイツ語、スペイン語、フランス語、ポルトガル語、イタリア語、簡体字中国語に対応しています。作品名は、訳がわかっている場合、選んだ言語で表示されます。

Fandex は一人で開発しています。間違いや足りないものがあれば、hello@fandex.org までご連絡ください。

表記
Fandex は Trakt を利用していますが、Trakt による推奨や認定を受けたものではありません。
本製品は TMDB および TMDB の API を使用していますが、TMDB による推奨、認定、その他の承認を受けたものではありません。
ゲームのデータは IGDB、本のデータは Open Library と Hardcover から提供されています。
```

### Release notes
<!-- count:ja-notes -->
```text
Fandex の最初の公開バージョンです。

映画、TV番組、ゲーム、本をひとつのライブラリに。
すべてのリリース日を、お住まいの国の日付でひとつのカレンダーに。
リリース日の朝 9 時、新シーズン、次のエピソードをお知らせ。
1 から 10 で評価すると、ほかの作品にあなたが付けそうな評価を、あなた自身の評価だけから予想します。
Trakt や Steam と同期、Letterboxd や IMDb からインポート。

間違いや足りないものは、「あなた」タブの「フィードバックを送る」からお知らせください。
```

---

## Counts

Characters, line breaks included, counted by script on 2026-12-23.

| Language | Title (30) | Short (80) | Full (4,000) | Release notes (500) |
|---|---|---|---|---|
| es | 29 | 77 | 2618 | 479 |
| fr | 26 | 74 | 2626 | 479 |
| pt | 26 | 74 | 2570 | 457 |
| it | 26 | 75 | 2570 | 457 |
| zh | 12 | 36 | 933 | 205 |
| ja | 17 | 51 | 1308 | 256 |
