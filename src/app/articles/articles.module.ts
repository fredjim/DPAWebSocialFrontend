import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ArticleFormComponent } from './components/article-form/article-form.component';
import { ArticleContainerComponent } from './components/article-container/article-container.component';
import { SharedModule } from '../shared/shared.module';
import { CarouselModule } from 'primeng/carousel';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { ReactiveFormsModule } from '@angular/forms';
import { ArticlesRoutingModule } from './articles-routing.module';
import { DialogModule } from 'primeng/dialog';
import { EditorModule } from 'primeng/editor';
import { InputTextModule } from 'primeng/inputtext';
import { ArticleTableEditorComponent } from './components/article-table-editor/article-table-editor.component';
import { ArticleTableViewComponent } from './components/article-table-view/article-table-view.component';
import { ArticleSkeletonComponent } from './components/article-skeleton/article-skeleton.component';

@NgModule({
  declarations: [
    ArticleFormComponent,
    ArticleContainerComponent,
    ArticleTableEditorComponent,
    ArticleTableViewComponent,
    ArticleSkeletonComponent
  ],
  imports: [
    CommonModule,
    SharedModule,
    CarouselModule,
    ReactiveFormsModule,
    ArticlesRoutingModule,
    DialogModule,
    EditorModule,
    InputTextModule,
    DragDropModule
  ],
  exports: [
    ArticleContainerComponent
  ]
})
export class ArticlesModule { }
