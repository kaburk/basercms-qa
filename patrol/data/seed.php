<?php
/**
 * 検証用のデータを入れる（patrol 専用）
 *
 * 使い方（コンテナの中の baserCMS の場所で、標準入力から流す）
 *   docker exec -i -w /var/www/html pt-mysql-php php -- <命令> [数] < seed.php
 *
 * 命令
 *   sample          試しのデータの前半（固定ページ・ブログ・受信メール。BcCustomContentを有効にする）
 *   sample2         試しのデータの後半（カスタムコンテンツ・アップロード）。sample のあとに流す
 *   extra           エイリアス・リンク・ゴミ箱・下書き・階層カテゴリ・コメント・アイキャッチ（アップデートの確認用。sample のあと）
 *   extra2          コンテンツリンクとエディタテンプレート。extra のあとに流す
 *   users           試しのユーザー（運営グループ2人）。パスワードは環境変数 QA_PASSWORD
 *   subsite         英語のサブサイト en（中に固定ページとブログ）
 *   bulk-contents   5階層の固定ページとフォルダ（既定500件）
 *   bulk-posts      ブログ記事（既定3000件）
 *   bulk-mails      受信メール（既定5000件）
 *
 * bulk-posts と bulk-mails は件数を早く作るためDBへ直接入れる。検索インデックスは作られないので、
 * 要るときは管理画面で検索インデックスを再構築する。
 */

use App\Application;
use BaserCore\Utility\BcContainer;
use Cake\Core\Plugin;
use Cake\Datasource\ConnectionManager;
use Cake\I18n\DateTime;
use Cake\ORM\TableRegistry;
use Cake\Routing\Router;

$root = getcwd();
require $root . '/vendor/autoload.php';
$cmd = $argv[1] ?? '';
$num = isset($argv[2]) ? (int)$argv[2] : 0;

$app = new Application($root . '/config');
$app->bootstrap();
$app->pluginBootstrap();
$builder = Router::createRouteBuilder('/');
$app->routes($builder);
$app->pluginRoutes($builder);
$app->getContainer();

$siteUrl = (string)env('SITE_URL');
if (!preg_match('#^https?://pt-[a-z-]+\.localhost:#', $siteUrl)) {
    fwrite(STDERR, "検証環境（pt-*.localhost）ではないので止めました: {$siteUrl}\n");
    exit(1);
}

// サービスにはログインユーザーを前提にしたものがあるので、管理者（ID 1）でログインした形にする
$admin = TableRegistry::getTableLocator()->get('BaserCore.Users')->find()->where(['Users.id' => 1])->contain('UserGroups')->first();
$auth = new class($admin) {
    public function __construct(private $user) {}
    public function getResult() { return new \Authentication\Authenticator\Result($this->user, \Authentication\Authenticator\Result::SUCCESS); }
};
Router::setRequest((new \Cake\Http\ServerRequest(['url' => '/baser/admin', 'params' => ['prefix' => 'Admin', 'plugin' => 'BaserCore', 'controller' => 'Dashboard', 'action' => 'index']]))
    ->withAttribute('authentication', $auth));

function svc(string $name) { return BcContainer::get()->get($name . 'Interface'); }
function tbl(string $name) { return TableRegistry::getTableLocator()->get($name); }
function content(string $title, string $name, int $parentId, int $siteId, string $plugin, string $type): array
{
    return [
        'title' => $title, 'name' => $name, 'parent_id' => $parentId, 'site_id' => $siteId,
        'plugin' => $plugin, 'type' => $type, 'self_status' => true, 'status' => true, 'author_id' => 1,
    ];
}
function page(string $title, string $name, int $parentId, int $siteId = 1, string $body = '')
{
    return svc('BaserCore\Service\PagesService')->create([
        'contents' => $body ?: "<p>{$title}の本文です。</p>",
        'content' => content($title, $name, $parentId, $siteId, 'BaserCore', 'Page'),
    ]);
}
function folder(string $title, string $name, int $parentId, int $siteId = 1)
{
    return svc('BaserCore\Service\ContentFoldersService')->create([
        'content' => content($title, $name, $parentId, $siteId, 'BaserCore', 'ContentFolder'),
    ]);
}
function blog(string $title, string $name, int $parentId, int $siteId = 1)
{
    return svc('BcBlog\Service\BlogContentsService')->create([
        'description' => "{$title}の説明", 'template' => 'default', 'list_count' => 10, 'list_direction' => 'DESC',
        'feed_count' => 10, 'comment_use' => true, 'comment_approve' => false, 'tag_use' => true, 'use_content' => true,
        'eye_catch_size_thumb_width' => 600, 'eye_catch_size_thumb_height' => 600,
        'eye_catch_size_mobile_thumb_width' => 150, 'eye_catch_size_mobile_thumb_height' => 150,
        'content' => content($title, $name, $parentId, $siteId, 'BcBlog', 'BlogContent'),
    ]);
}
function insertChunks(string $table, array $columns, int $total, callable $row): void
{
    $conn = ConnectionManager::get('default');
    $conn->transactional(function($conn) use ($table, $columns, $total, $row) {
        for ($i = 1; $i <= $total;) {
            $query = $conn->insertQuery($table)->insert($columns);
            for ($j = 0; $j < 50 && $i <= $total; $j++, $i++) $query->values($row($i));
            $query->execute();
        }
    });
}
function siteRoot(int $siteId): int
{
    return (int)tbl('BaserCore.Contents')->find()->where(['site_id' => $siteId, 'site_root' => true])->first()->id;
}
function enable(array $plugins): void
{
    foreach($plugins as $name) {
        if (Plugin::isLoaded($name)) continue;
        svc('BaserCore\Service\PluginsService')->install($name);
        echo "有効にしました: {$name}\n";
    }
}

function sample(): void
{
    $f = folder('試しのフォルダ', 'qa-folder', 1);
    $folderId = $f->content->id;
    for ($i = 1; $i <= 3; $i++) page("試しのページ{$i}", "qa-page{$i}", $folderId);

    $b = blog('試しのブログ', 'qa-blog', 1);
    $cats = [];
    foreach(['cat1' => '分類1', 'cat2' => '分類2'] as $name => $title) {
        $cats[] = svc('BcBlog\Service\BlogCategoriesService')->create($b->id, ['name' => $name, 'title' => $title, 'status' => true])->id;
    }
    $tag = svc('BcBlog\Service\BlogTagsService')->create(['name' => '試しのタグ']);
    for ($i = 1; $i <= 5; $i++) {
        svc('BcBlog\Service\BlogPostsService')->create([
            'blog_content_id' => $b->id, 'user_id' => 1, 'name' => "qa-post{$i}", 'title' => "試しの記事{$i}",
            'content' => "<p>概要{$i}</p>", 'detail' => "<p>詳しい本文{$i}</p>", 'blog_category_id' => $cats[$i % 2],
            'posted' => new DateTime("2026-12-0{$i} 10:00:00"), 'status' => $i !== 5, 'blog_tags' => ['_ids' => [$tag->id]],
        ]);
    }

    $m = tbl('BcMail.MailContents')->find()->contain('Contents')->first();
    $mails = svc('BcMail\Service\MailMessagesService');
    for ($i = 1; $i <= 3; $i++) {
        $mails->setup($m->id);
        $mails->create($m, mailRow($i));
    }

    enable(['BcCustomContent']);
    // 有効にした直後はサービスが登録されていないので、別のプロセスで続きを流す
    echo "試しのデータ（固定ページ・ブログ・メール）を入れました。続けて sample2 を流してください\n";
}
function sample2(): void
{
    $table = svc('BcCustomContent\Service\CustomTablesService')->create(['type' => 1, 'name' => 'qa_table', 'title' => '試しのテーブル', 'display_field' => 'title', 'has_child' => 0]);
    foreach([['qa_text', '文字', 'BcCcText', ''], ['qa_area', '文章', 'BcCcTextarea', ''], ['qa_select', '選択', 'BcCcSelect', "赤\n青\n黄"]] as [$name, $title, $type, $source]) {
        $field = svc('BcCustomContent\Service\CustomFieldsService')->create(['name' => $name, 'title' => $title, 'type' => $type, 'source' => $source, 'status' => 1]);
        svc('BcCustomContent\Service\CustomLinksService')->create([
            'custom_table_id' => $table->id, 'custom_field_id' => $field->id, 'name' => $name, 'title' => $title, 'type' => $type,
            'display_admin_list' => 1, 'display_front' => 1, 'search_target_admin' => 1, 'search_target_front' => 1, 'use_api' => 1, 'status' => 1,
        ]);
    }
    svc('BcCustomContent\Service\CustomContentsService')->create([
        'custom_table_id' => $table->id, 'description' => '試しのカスタムコンテンツ', 'template' => 'default',
        'list_count' => 10, 'list_order' => 'id', 'list_direction' => 'DESC',
        'content' => content('試しのカスタムコンテンツ', 'qa-custom', 1, 1, 'BcCustomContent', 'CustomContent'),
    ]);
    $entries = svc('BcCustomContent\Service\CustomEntriesService');
    $entries->setup($table->id);
    for ($i = 1; $i <= 3; $i++) {
        $entries->create([
            'custom_table_id' => $table->id, 'name' => "qa-entry{$i}", 'title' => "試しのエントリー{$i}", 'status' => 1, 'creator_id' => 1,
            'published' => new DateTime("2026-12-0{$i} 10:00:00"), 'qa_text' => "文字{$i}", 'qa_area' => "1行目\n2行目", 'qa_select' => '青',
        ]);
    }

    $tmp = TMP . 'qa-upload.png';
    $im = imagecreatetruecolor(800, 600);
    imagefill($im, 0, 0, imagecolorallocate($im, 80, 140, 200));
    imagepng($im, $tmp);
    foreach(['qa-image1.png', 'qa-image2.png'] as $name) {
        $copy = TMP . $name;
        copy($tmp, $copy);
        // サービスはログインユーザーを前提にしているので、テーブルに直接入れる
        $files = tbl('BcUploader.UploaderFiles');
        $files->saveOrFail($files->patchEntity($files->newEmptyEntity(), [
            'user_id' => 1, 'alt' => $name,
            'name' => new \Laminas\Diactoros\UploadedFile($copy, filesize($copy), UPLOAD_ERR_OK, $name, 'image/png'),
        ]));
        if (file_exists($copy)) unlink($copy);
    }
    unlink($tmp);
    echo "試しのデータ（カスタムコンテンツ・アップロード）を入れました\n";
}
function image(string $name): \Laminas\Diactoros\UploadedFile
{
    $path = TMP . $name;
    $im = imagecreatetruecolor(800, 600);
    imagefill($im, 0, 0, imagecolorallocate($im, 200, 120, 80));
    imagepng($im, $path);
    return new \Laminas\Diactoros\UploadedFile($path, filesize($path), UPLOAD_ERR_OK, $name, 'image/png');
}
function extra(): void
{
    $contents = tbl('BaserCore.Contents');
    $folder = $contents->find()->where(['name' => 'qa-folder'])->first();
    $src = $contents->find()->where(['name' => 'qa-page1'])->first();
    // エイリアス（サービスはログインユーザーを前提にしているので、同じ形をテーブルに入れる）
    $contents->saveOrFail($contents->newEntity(['alias_id' => $src->id, 'entity_id' => $src->entity_id]
        + content('試しのエイリアス', 'qa-alias', $folder->id, 1, 'BaserCore', 'Page')));
    // 下書きつきの固定ページ
    $page = page('下書きつきのページ', 'qa-draft', $folder->id);
    tbl('BaserCore.Pages')->updateAll(['draft' => '<p>下書きの本文です。</p>'], ['id' => $page->id]);
    // ゴミ箱
    $trash = page('ゴミ箱のページ', 'qa-trash', $folder->id);
    svc('BaserCore\Service\ContentsService')->delete($trash->content->id);

    $blogId = $contents->find()->where(['name' => 'qa-blog'])->first()->entity_id;
    $parent = tbl('BcBlog.BlogCategories')->find()->where(['blog_content_id' => $blogId, 'name' => 'cat1'])->first();
    svc('BcBlog\Service\BlogCategoriesService')->create($blogId, ['name' => 'cat1-1', 'title' => '分類1の子', 'parent_id' => $parent->id, 'status' => true]);
    $posts = tbl('BcBlog.BlogPosts');
    $post = $posts->find()->where(['BlogPosts.name' => 'qa-post1'])->first();
    svc('BcBlog\Service\BlogCommentsService')->add($blogId, $post->id, ['name' => '読者', 'message' => '試しのコメント']);
    $posts->setupUpload($blogId);
    $posts->saveOrFail($posts->patchEntity($post, ['eye_catch' => image('qa-eyecatch.png')]));
    $posts->updateAll(['content_draft' => '<p>概要の下書き</p>', 'detail_draft' => '<p>本文の下書き</p>'], ['id' => $post->id]);
    enable(['BcContentLink', 'BcEditorTemplate']);
    echo "アップデート確認用のデータを入れました。続けて extra2 を流してください\n";
}
function extra2(): void
{
    svc('BcContentLink\Service\ContentLinksService')->create([
        'url' => 'https://example.com/', 'content' => content('試しのリンク', 'qa-link', 1, 1, 'BcContentLink', 'ContentLink'),
    ]);
    svc('BcEditorTemplate\Service\EditorTemplatesService')->create([
        'name' => '試しのテンプレート', 'description' => '画像つき', 'html' => '<div class="qa-template"><p>ひな形</p></div>', 'image' => image('qa-template.png'),
    ]);
    echo "コンテンツリンクとエディタテンプレートを入れました\n";
}
function mailRow(int $i): array
{
    return [
        'name_1' => '試験', 'name_2' => "太郎{$i}", 'sex' => '男性', 'email_1' => "test{$i}@example.com", 'email_2' => "test{$i}@example.com",
        'tel' => '000-0000-0000', 'zip' => '000-0000', 'address_1' => '東京都', 'address_2' => '試験区', 'address_3' => '1-1',
        'category' => '資料請求', 'message' => "試しのお問い合わせ{$i}", 'root' => '検索エンジン',
    ];
}

switch($cmd) {
    case 'sample': sample(); break;
    case 'sample2': sample2(); break;
    case 'extra': extra(); break;
    case 'extra2': extra2(); break;
    case 'users':
        $password = (string)getenv('QA_PASSWORD');
        if ($password === '') exit("QA_PASSWORD を渡してください\n");
        foreach([['operator1', '運営一郎'], ['operator2', '運営二郎']] as [$name, $label]) {
            svc('BaserCore\Service\UsersService')->create([
                'name' => $name, 'real_name_1' => $label, 'real_name_2' => '', 'nickname' => $label, 'email' => "{$name}@example.com",
                'password' => $password, 'password_1' => $password, 'password_2' => $password, 'user_groups' => ['_ids' => [2]], 'status' => true,
            ]);
        }
        echo "運営グループのユーザーを2人作りました\n";
        break;
    case 'subsite':
        $site = svc('BaserCore\Service\SitesService')->create([
            'name' => 'en', 'display_name' => '英語サイト', 'title' => 'English Site', 'alias' => 'en', 'main_site_id' => 1, 'lang' => 'english', 'theme' => 'BcFront',
            'use_subdomain' => false, 'domain_type' => 0, 'status' => true,
        ]);
        $rootId = siteRoot($site->id);
        page('Home', 'index', $rootId, $site->id, '<p>English top page.</p>');
        page('About', 'about', $rootId, $site->id, '<p>About us.</p>');
        $b = blog('News', 'news', $rootId, $site->id);
        for ($i = 1; $i <= 3; $i++) {
            svc('BcBlog\Service\BlogPostsService')->create([
                'blog_content_id' => $b->id, 'user_id' => 1, 'name' => "en-post{$i}", 'title' => "English post {$i}",
                'content' => '<p>Summary</p>', 'detail' => '<p>Detail</p>', 'posted' => new DateTime("2026-12-0{$i} 10:00:00"), 'status' => true,
            ]);
        }
        echo "サブサイト en（id {$site->id}）を作りました\n";
        break;
    case 'bulk-contents':
        $total = $num ?: 500;
        ConnectionManager::get('default')->transactional(function() use ($total) {
            // 1〜5階層目のフォルダを順に掘り、残りを固定ページにして各階層へ散らす
            $parents = [folder('大量データ', 'qa-bulk', 1)->content->id];
            for ($d = 2; $d <= 5; $d++) $parents[] = folder("階層{$d}", "level{$d}", $parents[$d - 2])->content->id;
            for ($i = 6; $i <= $total; $i++) page("大量のページ{$i}", "bulk{$i}", $parents[$i % 5]);
        });
        echo "コンテンツを{$total}件作りました\n";
        break;
    case 'bulk-posts':
        $total = $num ?: 3000;
        $b = blog('大量のブログ', 'qa-bulk-blog', 1);
        $now = date('Y-m-d H:i:s');
        $start = new DateTime('2020-01-01 09:00:00');
        insertChunks('blog_posts', ['blog_content_id', 'no', 'name', 'title', 'content', 'detail', 'user_id', 'status', 'posted', 'created', 'modified'], $total,
            fn($i) => ['blog_content_id' => $b->id, 'no' => $i, 'name' => "bulk-post{$i}", 'title' => "大量の記事{$i}", 'content' => "<p>概要{$i}</p>",
                'detail' => '<p>' . str_repeat("本文{$i}。", 50) . '</p>', 'user_id' => 1, 'status' => true,
                'posted' => $start->addHours($i * 12)->format('Y-m-d H:i:s'), 'created' => $now, 'modified' => $now]);
        echo "ブログ記事を{$total}件作りました（ブログ {$b->id}）\n";
        break;
    case 'bulk-mails':
        $total = $num ?: 5000;
        $m = tbl('BcMail.MailContents')->find()->first();
        $start = new DateTime('2025-01-01 00:00:00');
        insertChunks("mail_message_{$m->id}", array_merge(array_keys(mailRow(1)), ['created', 'modified']), $total, function($i) use ($start) {
            $at = $start->addMinutes($i * 60)->format('Y-m-d H:i:s');
            return mailRow($i) + ['created' => $at, 'modified' => $at];
        });
        echo "受信メールを{$total}件作りました（メールフォーム {$m->id}）\n";
        break;
    default:
        exit("命令: sample / sample2 / extra / extra2 / users / subsite / bulk-contents / bulk-posts / bulk-mails\n");
}
