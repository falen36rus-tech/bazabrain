from django.urls import path

from . import views


app_name = "kb"
urlpatterns = [
    path("", views.home, name="home"),
    path("disciplines/", views.discipline_home, name="disciplines"),
    path("services/<str:slug>/", views.service_home, name="service"),
    path("services/<str:slug>/sections/", views.service_catalog, name="service_catalog"),
    path("services/<str:slug>/help/", views.service_help, name="service_help"),
    path("search/", views.search, name="search"),
    path("api/search/suggest/", views.suggest, name="suggest"),
    path("sections/<str:slug>/", views.section_detail, name="section"),
    path("articles/<str:slug>/", views.article_detail, name="article"),
    path("courses/<str:slug>/", views.course_detail, name="course"),
    path("courses/<str:slug>/quiz/start/", views.course_quiz_start, name="course_quiz_start"),
    path("courses/<str:slug>/quiz/submit/", views.course_quiz_submit, name="course_quiz_submit"),
    path("courses/<str:slug>/quiz/completed/", views.course_quiz_guest_complete, name="course_quiz_guest_complete"),
    path("course-results/<int:pk>/", views.course_quiz_result, name="course_quiz_result"),
    path("private/course-question-image/<int:pk>/", views.private_course_question_image, name="private_course_question_image"),
    path("private/image/<int:pk>/", views.private_file, name="private_file"),
    path("private/article-image/<int:pk>/", views.private_article_image, name="private_article_image"),
    path("private/attachment/<int:pk>/", views.private_attachment, name="private_attachment"),
    path("private/video/<int:pk>/", views.private_video, name="private_video"),
    path("private/course-video/<int:pk>/", views.private_course_video, name="private_course_video"),
]
