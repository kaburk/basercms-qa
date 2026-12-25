<?php
declare(strict_types=1);

namespace QaEventCheck\Event;

use BaserCore\Event\BcViewEventListener;
use BaserCore\Utility\BcContainerTrait;
use Cake\Event\EventInterface;
use QaEventCheck\Service\QaMarkServiceInterface;

class QaEventCheckViewEventListener extends BcViewEventListener
{
    use BcContainerTrait;

    public $events = ['header', 'footer', 'rightOfToolbar', 'beforeGetElementFileName'];

    public function header(EventInterface $event): void
    {
        $event->setData('out', $this->getService(QaMarkServiceInterface::class)->html('View header') . $event->getData('out'));
    }

    public function footer(EventInterface $event): void
    {
        $event->setData('out', $event->getData('out') . $this->getService(QaMarkServiceInterface::class)->html('View footer'));
    }

    public function rightOfToolbar(): void
    {
        echo '<li>' . $this->getService(QaMarkServiceInterface::class)->html('View rightOfToolbar') . '</li>';
    }

    /** パンくずのエレメントを、このプラグインのものに差し替える */
    public function beforeGetElementFileName(EventInterface $event): void
    {
        if (in_array($event->getData('name'), ['crumbs', 'BcFront.crumbs'], true)) $event->setData('name', 'QaEventCheck.qa_crumbs');
    }
}
