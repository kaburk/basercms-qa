<?php
declare(strict_types=1);

namespace QaEventCheck;

use BaserCore\BcPlugin;
use Cake\Core\ContainerInterface;
use QaEventCheck\ServiceProvider\QaEventCheckServiceProvider;

class QaEventCheckPlugin extends BcPlugin
{
    public function services(ContainerInterface $container): void
    {
        $container->addServiceProvider(new QaEventCheckServiceProvider());
    }
}
