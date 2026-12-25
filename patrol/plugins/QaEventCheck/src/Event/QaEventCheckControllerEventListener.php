<?php
declare(strict_types=1);

namespace QaEventCheck\Event;

use BaserCore\Event\BcControllerEventListener;
use BaserCore\Utility\BcContainerTrait;
use Cake\Event\EventInterface;
use QaEventCheck\Service\QaMarkServiceInterface;

class QaEventCheckControllerEventListener extends BcControllerEventListener
{
    use BcContainerTrait;

    public $events = ['BaserCore.Pages.beforeAdd', 'BaserCore.Pages.beforeEdit', 'BaserCore.Pages.afterEdit', 'BcMail.Mail.afterSendEmail'];

    public function baserCorePagesBeforeAdd(EventInterface $event): void
    {
        $this->getService(QaMarkServiceInterface::class)->log('Controller Pages.beforeAdd');
    }

    /** 保存する本文の末尾に目印を足す */
    public function baserCorePagesBeforeEdit(EventInterface $event): void
    {
        $this->getService(QaMarkServiceInterface::class)->log('Controller Pages.beforeEdit');
        $request = $event->getData('request');
        $contents = (string)$request->getData('contents');
        if (!str_contains($contents, 'QA-beforeEdit')) {
            $event->setData('request', $request->withData('contents', $contents . '<p>QA-beforeEdit</p>'));
        }
    }

    public function baserCorePagesAfterEdit(EventInterface $event): void
    {
        $this->getService(QaMarkServiceInterface::class)->log('Controller Pages.afterEdit');
    }

    public function bcMailMailAfterSendEmail(EventInterface $event): void
    {
        $this->getService(QaMarkServiceInterface::class)->log('Controller Mail.afterSendEmail');
    }
}
