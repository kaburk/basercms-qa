<?php
declare(strict_types=1);

namespace QaEventCheck\ServiceProvider;

use Cake\Core\ServiceProvider;
use QaEventCheck\Service\QaMarkService;
use QaEventCheck\Service\QaMarkServiceInterface;

class QaEventCheckServiceProvider extends ServiceProvider
{
    protected array $provides = [QaMarkServiceInterface::class];

    public function services($container): void
    {
        $container->defaultToShared(true);
        $container->add(QaMarkServiceInterface::class, QaMarkService::class);
    }
}
