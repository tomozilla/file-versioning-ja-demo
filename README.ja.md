# file-versioning-ja-demo

[English](README.md) | 日本語

**Supabase Storageのオブジェクトバージョニング**（2026年12月時点で公開アルファ）を試す、小さな学習用サンプルです。ファイルを上書きして前の版を残す、古い版を読む、2通りの方法で戻す、うっかり消して取り戻す、RLSで古い版を隠す、古い版が使う容量を調べる、までをスクリプトで試せます。あわせて、新入社員が書類を出し、人事が差し替え前の版を見て戻せる、小さな「提出書類ボックス」のWebアプリも入っています。

> **個人の学習記録です（非公式）。** どの会社の公式ツールでもありません。バージョニングは**公開アルファ**で、ダッシュボード自身が「本番での利用はおすすめしない」と表示します。動きは変わる可能性があります。ここにある内容は2026-12-10に動かしたものです。

Qiitaの日本語記事2本（手順編、Webアプリ編）のコードです。

コードのコメントと画面の文言は英語です。日本語のコメント・画面のコピーは [`ja/`](ja/) にあります。名前やファイルの中身はすべて架空です。

## ファイル

| ファイル | 内容 |
|---|---|
| `sql/01-policies.sql` | 非公開バケット `doc-box` のデモ用ポリシー（ログインした人は `doc-box/<ユーザーID>/...` だけ読み書きできる） |
| `sql/02-hide-old-versions.sql` | 任意：読み取りポリシーに `archived_at is null` を足す（本人には今の版だけ見せる） |
| `sql/03-size-by-version-state.sql` | 今のファイルと古い版の容量、ライフサイクルの最終実行 |
| `scripts/01-overwrite.mjs` 〜 `04-delete-and-recover.mjs` | 上書き／古い版を読む／戻す（move）／戻す（ダウンロード＋アップロード）／削除と復旧 |
| `scripts/99-purge.mjs` | 後片付け：デモ用ファイルの全部の版を完全に消す |
| `sql/app/` | アプリ用：人事の名簿、表示名、ポリシー、`doc_box_uploaders()` |
| `app/` | 提出書類ボックスのページ（HTML＋CDNのsupabase-js） |
| `ja/` | 日本語コメント・日本語画面のコピー |

## 必要なもの

- Supabaseのプロジェクト（バージョニングは**無料**のプロジェクトでも動きました。アプリ自体はProのプロジェクトでだけ動かしています）。
- Node.js 20.6以上（`--env-file` を使うため。私はNode 24）。`@supabase/supabase-js` **2.120.0**（私が使った版。発表記事では2.116.0以降。`package.json` とページのCDNのURLで固定）。
- ダッシュボードで作ったデモユーザー（Authentication → Users → Add user → Create new user、**Auto confirm user** をオン）。メールは `example.com`、パスワードは手元だけに置く。

## 手順（手順編）

1. Storage → **New bucket** で `doc-box`（非公開）を作る。
2. バケットの **Edit bucket → Bucket settings → Object versioning** をオン → Save → **Enable versioning**。ライフサイクルの欄には最初から**30日・10版**が入っています。意図して決めてください。
3. SQLエディタで `sql/01-policies.sql` を実行。
4. `npm install`。`.env.example` を `.env` にコピーして値を入れる（公開用キーだけ）。
5. スクリプトを順に実行（英語版 `README.md` のコマンドと同じ。日本語コメント版は `ja/scripts/`）。

```bash
node --env-file=.env scripts/01-overwrite.mjs
node --env-file=.env scripts/02-read-old-version.mjs
node --env-file=.env scripts/03-restore.mjs
node --env-file=.env scripts/03b-restore-keep-history.mjs
node --env-file=.env scripts/04-delete-and-recover.mjs
node --env-file=.env scripts/99-purge.mjs        # 後片付け（元に戻せません）
```

分かったこと（2026-12-10）：

- ダッシュボードの **Restore as current** と `move(path, path, { sourceVersionId })` は、戻した中身に**新しいバージョンID**が付き、戻した古い版は**履歴から消えます**（版の数は同じ）。
- `copy(path, path, { sourceVersionId })` は「The resource already exists」で失敗。全部の版を残すなら、ダウンロードしてアップロードし直す。
- `remove([path])` は削除マーカーを置くだけ。マーカーのIDを指定して `remove` すると戻る。ファイルの版のIDを指定すると、その版は**完全に消える**。
- バージョニングを**オンにする前から**あったファイルも、オンにした後に上書きすると古い版として残った。オンにする前の変更は戻せない。
- `sql/02-hide-old-versions.sql` を入れると、本人は古い版をIDを知っていても一覧・ダウンロード・署名付きURL・戻すのどれもできない（「Object not found」）。
- 画面で **Either**（例：7日・3版）を選ぶと、**ルールが2つ**保存された（`{noncurrentDays: 7}` と `{noncurrentDays: 1, newerNoncurrentVersions: 3}`）。保存直後に1回動き、次は約24時間後だった（`storage.bucket_lifecycle_states`）。

## アプリ（`app/`）

1. 上の1〜2を済ませ、デモユーザーを3人作る（`demo-newhire@example.com`、`demo-newhire2@example.com`、`demo-hr@example.com`）。
2. SQLエディタで `sql/app/01-app-schema.sql` → `sql/app/02-demo-users.sql`（手順編の4つのポリシーは置き換わります）。
3. `app/config.example.js` を `app/config.js`（.gitignore済み）にコピーし、URLと**公開用キー**を入れる。日本語画面は `ja/app/`。
4. `cd app && python3 -m http.server 8724` で `http://127.0.0.1:8724/` を開く。

- 新入社員には自分の「今の版」だけ、人事（`doc_box_staff` に登録）には全部の版。戻すときはダウンロード＋アップロードなので、経緯が全部残ります。
- `listV2` と `info` は「誰がアップロードしたか」を返しません。ページは人事専用の `doc_box_uploaders()` で `owner_id` を読みます（`owner_id` はStorageがログイン情報から入れるので偽れない）。
- 戻す前に今の版のIDを取り直し、画面を開いた後に新しいファイルが届いていたら戻しません。ごく短い競合の窓は残ります。
- **削除のポリシーはありません**。なお、削除のポリシーがないまま `remove()` を呼ぶと、**エラーにならず `data: []`（何も消えていない）**が返ります。削除ボタンを足すなら `data.length` も確かめてください。

2026-12-10に、まっさらなコピーから確かめたこと：全部のスクリプト（英語・`ja/`）、アプリのSQL 2本を2回ずつ実行、日本語のページ（提出・差し替え・人事の「戻す」・開きっぱなしの画面の確認・ダブルクリック）、英語のページ（人事の画面・戻す）。

## 費用

- バージョニングとライフサイクルに**専用の料金はありません**。ただし**古い版もStorageの容量に数えられます**（確認画面にも出ます）。ドキュメント（2026-12-10確認）：Freeは1GBまで、Pro/Teamは100GBまで含まれ、超えた分は**1GB・1か月あたり0.0213ドル**。請求書では確認していません。
- アプリはEdge Functionを使いません。人事が画面を開くたびに約4＋（人数×3）回のリクエスト。自動更新はなし。「戻す」は中身をもう一度保存するので、1版ぶん容量が増えます。
- 見積もり（私の計算）：新入社員100人 × 書類3つ × 1MB × 平均3版 ≈ 0.9GB（Freeの1GBにほぼ届く）。
- 私の実行で使ったのは、スクリプトで数百バイト、アプリで数十KBの画像です。

## セキュリティの注意

- ページは**公開用キー**だけを使います。誰が何を見られるかはStorageのRLSで決まります。シークレットキー（service_role）はページにもリポジトリにも入れないでください。
- 古い版にも同じ個人情報が残ります（間違えた口座番号、前の住所など）。誰が古い版を読めるか、その人の全部の版をどう消すかを決めておいてください。
- このデモでは、バケットにファイルの大きさ・種類の制限を付けていません。実際に使うなら、バケットに付けてください（Edit bucket → Restrict file size / Restrict MIME types）。ページのファイル選択の絞り込みは、守りになりません。

## 確かめていないこと

- ライフサイクルで古い版が実際に消えるところ（1日1回ほど動くため。プロジェクトは同じ日に削除）。
- バージョニングの一時停止、S3互換の接続口、セルフホスト。
- supabase-jsでのライフサイクル設定（`updateBucketLifecycle`）。ログインしたユーザーでは `getBucket` すら「Bucket not found」でした。シークレットキーは使っていません。

## 後片付け

`scripts/99-purge.mjs` を実行し、デモ用のポリシー・表・関数・ユーザーを消してください。ドキュメントによると、バージョニング中のバケットは古い版が残っていると削除できず、バケットを空にする処理はバックグラウンドで最大1時間ほどかかります。私の実行では、3行だけの小さなバケットで **Edit bucket → Empty bucket** を押し、約20秒後に数えたら0件で、そのあと **Delete bucket** で削除できました。

## ライセンス

MIT（[LICENSE](LICENSE)）。
