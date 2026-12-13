using Airbnb.Messaging;
using Airbnb.Modules.Experiences.Contracts;
using Airbnb.Modules.Reviews.Contracts;

namespace Airbnb.Api.Messaging;

// A module exposes nothing but its module class, so consumers live in the host and hand the event to the module
// through its Contracts interface.
internal sealed class ExperiencesReviewSubmittedHandler(IExperienceReviewStats stats) : IMessageHandler<ReviewSubmitted>
{
    public Task HandleAsync(ReviewSubmitted message, CancellationToken cancellationToken) =>
        message.SubjectType == ReviewSubjectType.Experience
            ? stats.ApplyReviewAsync(message.ReviewId, message.SubjectId, message.Rating, cancellationToken)
            : Task.CompletedTask;
}
