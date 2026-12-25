<?php
declare(strict_types=1);

namespace QaEventCheck\Event;

use BaserCore\Event\BcHelperEventListener;
use BaserCore\Utility\BcContainerTrait;
use Cake\Event\EventInterface;
use QaEventCheck\Service\QaMarkServiceInterface;

class QaEventCheckHelperEventListener extends BcHelperEventListener
{
    use BcContainerTrait;

    public $events = ['Form.afterEnd'];

    public function formAfterEnd(EventInterface $event): void
    {
        $event->setData('out', $event->getData('out') . $this->getService(QaMarkServiceInterface::class)->html('Helper Form.afterEnd'));
    }
}
