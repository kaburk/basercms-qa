<?php
declare(strict_types=1);

namespace QaEventCheck\Event;

use BaserCore\Event\BcModelEventListener;
use BaserCore\Utility\BcContainerTrait;
use Cake\Event\EventInterface;
use QaEventCheck\Service\QaMarkServiceInterface;

class QaEventCheckModelEventListener extends BcModelEventListener
{
    use BcContainerTrait;

    public $events = ['BaserCore.Pages.afterSave', 'BcBlog.BlogPosts.afterSave'];

    public function baserCorePagesAfterSave(EventInterface $event): void
    {
        $this->getService(QaMarkServiceInterface::class)->log('Model Pages.afterSave');
    }

    public function bcBlogBlogPostsAfterSave(EventInterface $event): void
    {
        $this->getService(QaMarkServiceInterface::class)->log('Model BlogPosts.afterSave');
    }
}
