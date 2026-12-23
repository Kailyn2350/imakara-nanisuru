/** 운영자·개인정보·데이터 출처 안내(/about/). 실제 동작이 바뀌면 이 글도 함께 고친다. */
export const ABOUT_UPDATED = '2026-12-23';

export const ABOUT_BODY = `
<h1>このサイトについて</h1>
<p class="meta">更新日：<time datetime="${ABOUT_UPDATED}">2026年12月23日</time></p>
<p>「今から何する？」は、個人が運営している無料のサイトです。いくつかの質問に答えると、今の時間に行けそうな場所やお店を1件ずつ提案します。</p>

<h2>お問い合わせ</h2>
<p>掲載内容の間違い、閉店した場所、写真の扱いなどのご連絡は、Instagramの <a href="https://www.instagram.com/imakarago_jp/" target="_blank" rel="noopener">@imakarago_jp</a> へDMでお願いします。</p>

<h2>広告について</h2>
<p>当サイトはアフィリエイト広告を利用しており、リンク先での予約により運営者が報酬を受け取る場合があります。広告のリンクには「広告」と表示します。</p>

<h2>プライバシー</h2>
<ul>
<li><b>位置情報</b>：許可した場合だけ、近くの場所を探すために使います。検索のときに当サイトのサーバーを通じて、ホットペッパーグルメ、Wikipedia、OpenStreetMapの検索サービスへ緯度・経度を送ります。当サイトのデータベースには保存しません。</li>
<li><b>入力した駅名・地名</b>：場所を調べるために、OpenStreetMapと国土地理院の検索サービスへ送ります。</li>
<li><b>AIの質問とおすすめ順</b>：質問への答え、今の時間帯、近くの候補の情報（種類・予算・徒歩時間など）をCloudflareのAIサービスへ送り、次の質問とおすすめの順番を作ります。緯度・経度や選んだ駅名は送りません。答えの内容は当サイトのデータベースに保存しません。使いすぎを防ぐため、IPアドレスを変換した値と利用回数だけを最長2日間保存します。AIを使わない「いつもの質問」も選べます。</li>
<li><b>ブラウザに残す情報</b>：画面の明るさ設定、最近選んだエリア、表示中の検索結果をお使いの端末に保存します。ブラウザの設定から削除できます。</li>
<li><b>外部サービス</b>：サイトの配信にCloudflareを利用しています。写真はWikimedia Commonsやホットペッパーグルメから直接読み込むため、IPアドレスなどが各サービスに伝わります。</li>
<li><b>Google マップの写真</b>：写真がない場所では、その場所の名前と位置をGoogleへ送り、写真をGoogleのサーバーから直接読み込むことがあります。お使いの方の現在地は送りません。この機能には<a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noopener">Google マップの利用規約</a>と<a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Googleのプライバシーポリシー</a>が適用されます。</li>
<li><b>アクセス解析</b>：ページの閲覧数や参照元を知るために、Cloudflare Web Analyticsを利用しています。Cookieは使わず、個人を特定する情報は収集しません。</li>
<li><b>広告リンク</b>：広告のリンクを開くと、予約の成果を確認するために、広告配信会社や予約サイトがCookieを使うことがあります。</li>
</ul>

<h2>情報の出典</h2>
<ul>
<li>お店の情報：Powered by <a href="https://webservice.recruit.co.jp/" target="_blank" rel="noopener">ホットペッパーグルメ Webサービス</a></li>
<li>地図・スポット・チェーン店の情報：<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>（ODbL）</li>
<li>スポットの説明の一部：<a href="https://ja.wikipedia.org/" target="_blank" rel="noopener">ウィキペディア日本語版</a>（<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 4.0</a>）。冒頭の文を抜粋しています。</li>
<li>スポット・チェーン店の写真：<a href="https://commons.wikimedia.org/" target="_blank" rel="noopener">Wikimedia Commons</a>。作者とライセンスは、各写真の下のリンクから確認できます。</li>
</ul>

<h2>ご利用の前に</h2>
<p>営業時間、料金、閉店などの情報は変わることがあります。お出かけ前に公式サイトや電話でご確認ください。徒歩時間は距離から計算した目安です。</p>
`;
