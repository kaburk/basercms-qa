<?php
declare(strict_types=1);

namespace QaEventCheck\Service;

/**
 * 目印の出し方。DIコンテナから取り出せるかの確認も兼ねる
 */
class QaMarkService implements QaMarkServiceInterface
{
    public function html(string $label): string
    {
        return '<span class="qa-event">[QA:' . h($label) . ']</span>';
    }

    public function log(string $label): void
    {
        file_put_contents(LOGS . 'qa-event.log', date('Y-m-d H:i:s') . ' ' . $label . "\n", FILE_APPEND);
    }
}
