<?php
declare(strict_types=1);

namespace QaEventCheck\Service;

interface QaMarkServiceInterface
{
    public function html(string $label): string;
    public function log(string $label): void;
}
